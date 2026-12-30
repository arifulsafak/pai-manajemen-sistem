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
import { generateClientTxId } from '../utils/syncLogic';
import {
  computeScoreOutcome,
  determineScoreChangeType,
  makeScoreDocId,
} from '../utils/assessmentUtils';
import type {
  Assessment,
  AssessmentFormInput,
  BulkScoreEntry,
  ClassRoom,
  LearningObjective,
  QuestionBankFormInput,
  QuestionBankItem,
  Score,
  ScoreHistory,
} from '../types';

function questionColPath(schoolId: string) {
  return `schools/${schoolId}/questionBank`;
}
function assessmentColPath(schoolId: string) {
  return `schools/${schoolId}/assessments`;
}
function scoreColPath(schoolId: string) {
  return `schools/${schoolId}/scores`;
}
function scoreHistoryColPath(schoolId: string) {
  return `schools/${schoolId}/scoreHistory`;
}

function makeDocId(prefix: string): string {
  return `${prefix}-${generateClientTxId().slice(0, 12)}`;
}

// ------------------------------------------------------------------
// Question Bank & Kisi-Kisi
// ------------------------------------------------------------------
export async function listQuestionBank(
  schoolId: string,
  academicYearId: string
): Promise<QuestionBankItem[]> {
  const path = questionColPath(schoolId);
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
        ...(d.data() as Omit<QuestionBankItem, 'id'>),
      }))
      .sort((a, b) => {
        if (a.grade !== b.grade) return a.grade - b.grade;
        if (a.element !== b.element) return a.element.localeCompare(b.element);
        return a.indicator.localeCompare(b.indicator);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createQuestionBankItem(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: QuestionBankFormInput,
  linkedTp: LearningObjective
): Promise<QuestionBankItem> {
  const path = questionColPath(schoolId);
  const id = makeDocId('qbk');
  const cleanedOptions =
    input.questionType === 'pg'
      ? input.options.map((o) => o.trim()).filter(Boolean).slice(0, 5)
      : [];
  const payload = {
    schoolId,
    academicYearId,
    learningObjectiveId: linkedTp.id,
    grade: linkedTp.grade,
    phase: linkedTp.phase,
    semester: linkedTp.semester,
    element: linkedTp.element,
    questionType: input.questionType,
    cognitiveLevel: input.cognitiveLevel,
    difficulty: input.difficulty,
    indicator: input.indicator.trim(),
    prompt: input.prompt.trim(),
    options: cleanedOptions,
    answerKey: input.answerKey.trim(),
    maxScore: Math.round(input.maxScore),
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

export async function updateQuestionBankItem(
  schoolId: string,
  questionId: string,
  actorUid: string,
  input: QuestionBankFormInput,
  linkedTp: LearningObjective
): Promise<void> {
  const path = `${questionColPath(schoolId)}/${questionId}`;
  const cleanedOptions =
    input.questionType === 'pg'
      ? input.options.map((o) => o.trim()).filter(Boolean).slice(0, 5)
      : [];
  try {
    await updateDoc(doc(db, questionColPath(schoolId), questionId), {
      learningObjectiveId: linkedTp.id,
      grade: linkedTp.grade,
      phase: linkedTp.phase,
      semester: linkedTp.semester,
      element: linkedTp.element,
      questionType: input.questionType,
      cognitiveLevel: input.cognitiveLevel,
      difficulty: input.difficulty,
      indicator: input.indicator.trim(),
      prompt: input.prompt.trim(),
      options: cleanedOptions,
      answerKey: input.answerKey.trim(),
      maxScore: Math.round(input.maxScore),
      sourceReference: input.sourceReference.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuestionBankItem(
  schoolId: string,
  questionId: string
): Promise<void> {
  const path = `${questionColPath(schoolId)}/${questionId}`;
  try {
    await deleteDoc(doc(db, questionColPath(schoolId), questionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Assessments (Diagnostik, Formatif, Sumatif, Praktik, Proyek, Observasi, Portofolio)
// ------------------------------------------------------------------
export async function listAssessments(
  schoolId: string,
  academicYearId: string
): Promise<Assessment[]> {
  const path = assessmentColPath(schoolId);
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
        ...(d.data() as Omit<Assessment, 'id'>),
      }))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.title.localeCompare(b.title);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAssessment(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: AssessmentFormInput,
  classRoom: ClassRoom
): Promise<Assessment> {
  const path = assessmentColPath(schoolId);
  const id = makeDocId('asm');
  const cleanRubric = input.rubricCriteria
    .map((r) => ({
      id: r.id || makeDocId('rb'),
      criterion: r.criterion.trim(),
      maxPoints: Math.round(r.maxPoints),
      descriptor: r.descriptor.trim(),
    }))
    .slice(0, 15);
  const payload = {
    schoolId,
    academicYearId,
    title: input.title.trim(),
    type: input.type,
    classId: classRoom.id,
    className: classRoom.name,
    grade: classRoom.grade,
    phase: classRoom.phase,
    semester: input.semester,
    learningObjectiveId: input.learningObjectiveId,
    date: input.date.trim(),
    maxScore: Math.round(input.maxScore),
    kktpScore: Math.round(input.kktpScore),
    weight: Math.round(input.weight),
    description: input.description.trim(),
    rubricCriteria: cleanRubric,
    questionIds: input.questionIds.slice(0, 100),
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

export async function updateAssessment(
  schoolId: string,
  assessmentId: string,
  actorUid: string,
  input: AssessmentFormInput,
  classRoom: ClassRoom
): Promise<void> {
  const path = `${assessmentColPath(schoolId)}/${assessmentId}`;
  const cleanRubric = input.rubricCriteria
    .map((r) => ({
      id: r.id || makeDocId('rb'),
      criterion: r.criterion.trim(),
      maxPoints: Math.round(r.maxPoints),
      descriptor: r.descriptor.trim(),
    }))
    .slice(0, 15);
  try {
    await updateDoc(doc(db, assessmentColPath(schoolId), assessmentId), {
      title: input.title.trim(),
      type: input.type,
      classId: classRoom.id,
      className: classRoom.name,
      grade: classRoom.grade,
      phase: classRoom.phase,
      semester: input.semester,
      learningObjectiveId: input.learningObjectiveId,
      date: input.date.trim(),
      maxScore: Math.round(input.maxScore),
      kktpScore: Math.round(input.kktpScore),
      weight: Math.round(input.weight),
      description: input.description.trim(),
      rubricCriteria: cleanRubric,
      questionIds: input.questionIds.slice(0, 100),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAssessment(
  schoolId: string,
  assessmentId: string
): Promise<void> {
  const path = `${assessmentColPath(schoolId)}/${assessmentId}`;
  try {
    await deleteDoc(doc(db, assessmentColPath(schoolId), assessmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface AssessmentWeightUpdate {
  id: string;
  weight: number;
}

/**
 * Updates weights across multiple assessments in chunked Firestore writeBatches.
 * Strictly touches only allowed keys (weight, updatedAt, updatedBy) per firestore.rules.
 */
export async function updateAssessmentWeights(
  schoolId: string,
  updates: AssessmentWeightUpdate[],
  actorUid: string
): Promise<number> {
  if (updates.length === 0) return 0;
  const colPath = assessmentColPath(schoolId);
  const CHUNK_SIZE = 400;
  let updatedCount = 0;

  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const safeWeight = Math.round(item.weight);
      if (!Number.isInteger(safeWeight) || safeWeight < 1 || safeWeight > 100) {
        throw new Error(`Bobot asesmen tidak valid (${item.weight}). Wajib bilangan bulat 1–100.`);
      }
      const ref = doc(db, colPath, item.id);
      batch.update(ref, {
        weight: safeWeight,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
      updatedCount += 1;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, colPath);
    }
  }

  return updatedCount;
}

// ------------------------------------------------------------------
// Scores (Deterministic IDs + Immutable History Audit Trail)
// ------------------------------------------------------------------
export async function listScores(
  schoolId: string,
  academicYearId: string,
  assessmentId?: string
): Promise<Score[]> {
  const path = scoreColPath(schoolId);
  try {
    const constraints = [
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
    ];
    if (assessmentId) {
      constraints.push(where('assessmentId', '==', assessmentId));
    }
    const q = query(collection(db, path), ...constraints, limit(1000));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Score, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listScoreHistory(
  schoolId: string,
  academicYearId: string,
  assessmentId?: string
): Promise<ScoreHistory[]> {
  const path = scoreHistoryColPath(schoolId);
  try {
    const constraints = [
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
    ];
    if (assessmentId) {
      constraints.push(where('assessmentId', '==', assessmentId));
    }
    const q = query(collection(db, path), ...constraints, limit(400));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ScoreHistory, 'id'>),
      }))
      .sort((a, b) => {
        const ms = (v: unknown): number => {
          if (!v) return 0;
          if (v instanceof Date) return v.getTime();
          if (typeof v === 'object' && v !== null && 'toDate' in v && typeof (v as { toDate: () => Date }).toDate === 'function') {
            return (v as { toDate: () => Date }).toDate().getTime();
          }
          if (typeof v === 'string') return new Date(v).getTime();
          return 0;
        };
        return ms(b.createdAt) - ms(a.createdAt);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SaveBulkScoresResult {
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
}

export async function saveBulkScores(
  schoolId: string,
  academicYearId: string,
  assessment: Assessment,
  entries: BulkScoreEntry[],
  existingScores: Score[],
  actorUid: string,
  actorName: string
): Promise<SaveBulkScoresResult> {
  const existingMap = new Map(existingScores.map((s) => [s.id, s]));
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  // Firestore writeBatch limit is 500 ops; each changed student writes 2 docs (score + scoreHistory).
  // Process in safe chunks of 200 students (<= 400 ops per batch).
  const CHUNK_SIZE = 200;
  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    let opsInBatch = 0;

    for (const entry of chunk) {
      const scoreId = makeScoreDocId(assessment.id, entry.studentId);
      const prev = existingMap.get(scoreId);
      const rawScore = Math.max(0, Math.min(assessment.maxScore, Number(entry.rawScore) || 0));
      const remedialScore = entry.hasRemedial
        ? Math.max(0, Math.min(assessment.maxScore, Number(entry.remedialScore) || 0))
        : 0;
      const outcome = computeScoreOutcome(
        rawScore,
        entry.hasRemedial,
        remedialScore,
        assessment.kktpScore,
        assessment.maxScore
      );
      const remedialNote = entry.remedialNote.trim().slice(0, 500);
      const enrichmentNote = entry.enrichmentNote.trim().slice(0, 500);
      const feedback = entry.feedback.trim().slice(0, 500);

      // Skip exact no-op updates to save quota and prevent noisy history rows
      if (
        prev &&
        prev.rawScore === rawScore &&
        prev.hasRemedial === entry.hasRemedial &&
        prev.remedialScore === remedialScore &&
        prev.finalScore === outcome.finalScore &&
        prev.status === outcome.status &&
        prev.remedialNote === remedialNote &&
        prev.enrichmentNote === enrichmentNote &&
        prev.feedback === feedback
      ) {
        skippedCount += 1;
        continue;
      }

      const changeType = determineScoreChangeType(
        prev,
        rawScore,
        entry.hasRemedial,
        remedialScore,
        outcome.status
      );
      const reason = (
        entry.reason.trim() ||
        (prev
          ? changeType === 'remedial'
            ? 'Input nilai remedial'
            : 'Pembaruan nilai asesmen'
          : 'Input nilai awal')
      ).slice(0, 200);

      const scoreRef = doc(db, scoreColPath(schoolId), scoreId);
      if (!prev) {
        batch.set(scoreRef, {
          schoolId,
          academicYearId,
          assessmentId: assessment.id,
          studentId: entry.studentId,
          studentName: entry.studentName.trim().slice(0, 150),
          classId: assessment.classId,
          grade: assessment.grade,
          semester: assessment.semester,
          learningObjectiveId: assessment.learningObjectiveId,
          rawScore,
          hasRemedial: entry.hasRemedial,
          remedialScore,
          finalScore: outcome.finalScore,
          status: outcome.status,
          remedialNote,
          enrichmentNote,
          feedback,
          revisionCount: 1,
          lastChangeReason: reason,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actorUid,
          updatedBy: actorUid,
        });
        createdCount += 1;
      } else {
        batch.update(scoreRef, {
          studentName: entry.studentName.trim().slice(0, 150),
          classId: assessment.classId,
          grade: assessment.grade,
          semester: assessment.semester,
          learningObjectiveId: assessment.learningObjectiveId,
          rawScore,
          hasRemedial: entry.hasRemedial,
          remedialScore,
          finalScore: outcome.finalScore,
          status: outcome.status,
          remedialNote,
          enrichmentNote,
          feedback,
          revisionCount: (prev.revisionCount || 1) + 1,
          lastChangeReason: reason,
          updatedAt: serverTimestamp(),
          updatedBy: actorUid,
        });
        updatedCount += 1;
      }

      const historyId = makeDocId('sh');
      const historyRef = doc(db, scoreHistoryColPath(schoolId), historyId);
      batch.set(historyRef, {
        schoolId,
        academicYearId,
        scoreId,
        assessmentId: assessment.id,
        studentId: entry.studentId,
        studentName: entry.studentName.trim().slice(0, 150),
        previousScore: prev ? prev.finalScore : -1,
        newScore: outcome.finalScore,
        previousStatus: prev ? prev.status : 'belum_ada',
        newStatus: outcome.status,
        changeType,
        reason,
        actorUid,
        actorName: actorName.trim().slice(0, 120) || 'Guru PAI',
        createdAt: serverTimestamp(),
      });
      opsInBatch += 2;
    }

    if (opsInBatch > 0) {
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, scoreColPath(schoolId));
      }
    }
  }

  return { createdCount, updatedCount, skippedCount };
}
