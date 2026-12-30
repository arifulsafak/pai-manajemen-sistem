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
  writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId, toMillis } from '../utils/syncLogic';
import { ATTITUDE_ASPECT_MAP } from '../utils/attitudeConstants';
import { level4ToScore100 } from '../utils/tahfidzUtils';
import {
  GRADE_IMPORT_ASSESSMENT_CATEGORIES,
  makeDisciplineDocId,
  makeHabituationDocId,
} from '../utils/gradeImportUtils';
import { createAssessment, saveBulkScores } from './assessmentRepository';
import {
  createAttitudeObservation,
  updateAttitudeObservation,
} from './attitudeRepository';
import {
  createTahfidzRecord,
  updateTahfidzRecord,
} from './tahfidzRepository';
import { recordAuditLog } from './auditLogRepository';
import type {
  Assessment,
  AssessmentType,
  BulkScoreEntry,
  ClassRoom,
  DisciplineRecord,
  GradeDuplicatePolicy,
  GradeImportBatch,
  GradeImportCategory,
  GradeImportErrorRecord,
  GradeImportPreviewRow,
  HabituationParticipationStatus,
  HabituationRecord,
  Score,
  SemesterType,
  Student,
  UserRole,
} from '../types';

function batchesCol(schoolId: string) {
  return `schools/${schoolId}/gradeImportBatches`;
}
function errorsCol(schoolId: string) {
  return `schools/${schoolId}/gradeImportErrors`;
}
function disciplineCol(schoolId: string) {
  return `schools/${schoolId}/disciplineRecords`;
}
function habituationCol(schoolId: string) {
  return `schools/${schoolId}/habituationRecords`;
}

function makeDocId(prefix: string): string {
  return `${prefix}-${generateClientTxId().slice(0, 12)}`;
}

// ------------------------------------------------------------------
// Batch History & Error Logs
// ------------------------------------------------------------------
export async function listGradeImportBatches(
  schoolId: string,
  academicYearId: string
): Promise<GradeImportBatch[]> {
  const path = batchesCol(schoolId);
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
        ...(d.data() as Omit<GradeImportBatch, 'id'>),
      }))
      .sort((a, b) => (toMillis(b.createdAt) || 0) - (toMillis(a.createdAt) || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function cancelGradeImportBatch(
  schoolId: string,
  batchId: string,
  actorUid: string,
  reasonNote: string
): Promise<void> {
  const path = `${batchesCol(schoolId)}/${batchId}`;
  try {
    await updateDoc(doc(db, batchesCol(schoolId), batchId), {
      status: 'cancelled',
      sourceNote: reasonNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listGradeImportErrors(
  schoolId: string,
  batchId: string
): Promise<GradeImportErrorRecord[]> {
  const path = errorsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('batchId', '==', batchId),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GradeImportErrorRecord, 'id'>),
      }))
      .sort((a, b) => a.rowNumber - b.rowNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------------
// Discipline Records CRUD
// ------------------------------------------------------------------
export async function listDisciplineRecords(
  schoolId: string,
  academicYearId: string
): Promise<DisciplineRecord[]> {
  const path = disciplineCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(600)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<DisciplineRecord, 'id'>),
      }))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.studentName.localeCompare(b.studentName, 'id');
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SaveDisciplineInput {
  semester: SemesterType;
  classRoom: ClassRoom;
  student: Student;
  date: string;
  hadirCount: number;
  sakitCount: number;
  izinCount: number;
  alphaCount: number;
  lateCount: number;
  orderlinessScore: number | null;
  agreementScore: number | null;
  disciplineNotes: string;
  source: 'manual' | 'import' | 'attendance_sync';
  importBatchId?: string;
}

export async function saveDisciplineRecord(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: SaveDisciplineInput,
  customId?: string
): Promise<{ record: DisciplineRecord; mode: 'created' | 'updated' }> {
  const colPath = disciplineCol(schoolId);
  const id =
    customId ||
    makeDisciplineDocId(academicYearId, input.semester, input.student.id, input.date);
  const docRef = doc(db, colPath, id);
  const docPath = `${colPath}/${id}`;

  const clampInt = (n: number, max: number) =>
    Math.max(0, Math.min(max, Math.round(Number.isFinite(n) ? n : 0)));
  const clampOptRubric = (n: number | null) =>
    n === null ? null : Math.max(1, Math.min(4, Math.round(n)));

  const common = {
    semester: input.semester,
    classId: input.classRoom.id,
    className: input.classRoom.name.trim().slice(0, 40),
    studentName: input.student.fullName.trim().slice(0, 150),
    date: input.date.trim(),
    hadirCount: clampInt(input.hadirCount, 366),
    sakitCount: clampInt(input.sakitCount, 366),
    izinCount: clampInt(input.izinCount, 366),
    alphaCount: clampInt(input.alphaCount, 366),
    lateCount: clampInt(input.lateCount, 366),
    orderlinessScore: clampOptRubric(input.orderlinessScore),
    agreementScore: clampOptRubric(input.agreementScore),
    disciplineNotes: input.disciplineNotes.trim().slice(0, 400),
    source: input.source,
    importBatchId: (input.importBatchId || '').trim().slice(0, 128),
  };

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const prev = snap.data() as DisciplineRecord;
      await updateDoc(docRef, {
        ...common,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
      return {
        record: { ...prev, id, ...common, updatedAt: new Date(), updatedBy: actorUid },
        mode: 'updated',
      };
    }

    const createPayload = {
      schoolId,
      academicYearId,
      studentId: input.student.id,
      ...common,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actorUid,
      updatedBy: actorUid,
    };
    await setDoc(docRef, createPayload);
    return {
      record: {
        id,
        ...createPayload,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      mode: 'created',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteDisciplineRecord(
  schoolId: string,
  recordId: string
): Promise<void> {
  const path = `${disciplineCol(schoolId)}/${recordId}`;
  try {
    await deleteDoc(doc(db, disciplineCol(schoolId), recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Habituation Records CRUD
// ------------------------------------------------------------------
export async function listHabituationRecords(
  schoolId: string,
  academicYearId: string
): Promise<HabituationRecord[]> {
  const path = habituationCol(schoolId);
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
        ...(d.data() as Omit<HabituationRecord, 'id'>),
      }))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.studentName.localeCompare(b.studentName, 'id');
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SaveHabituationInput {
  semester: SemesterType;
  classRoom: ClassRoom;
  student: Student;
  activityName: string;
  date: string;
  participationStatus: HabituationParticipationStatus;
  frequency: number;
  qualityScore: number | null;
  notes: string;
  source: 'manual' | 'import';
  importBatchId?: string;
}

export async function saveHabituationRecord(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: SaveHabituationInput,
  customId?: string
): Promise<{ record: HabituationRecord; mode: 'created' | 'updated' }> {
  const colPath = habituationCol(schoolId);
  const id =
    customId ||
    makeHabituationDocId(
      academicYearId,
      input.semester,
      input.student.id,
      input.activityName,
      input.date
    );
  const docRef = doc(db, colPath, id);
  const docPath = `${colPath}/${id}`;

  const common = {
    semester: input.semester,
    classId: input.classRoom.id,
    className: input.classRoom.name.trim().slice(0, 40),
    studentName: input.student.fullName.trim().slice(0, 150),
    activityName: input.activityName.trim().slice(0, 120),
    date: input.date.trim(),
    participationStatus: input.participationStatus,
    frequency: Math.max(0, Math.min(366, Math.round(Number.isFinite(input.frequency) ? input.frequency : 0))),
    qualityScore:
      input.participationStatus === 'btd' || input.qualityScore === null
        ? null
        : Math.max(1, Math.min(4, Math.round(input.qualityScore))),
    notes: input.notes.trim().slice(0, 400),
    source: input.source,
    importBatchId: (input.importBatchId || '').trim().slice(0, 128),
  };

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const prev = snap.data() as HabituationRecord;
      await updateDoc(docRef, {
        ...common,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
      return {
        record: { ...prev, id, ...common, updatedAt: new Date(), updatedBy: actorUid },
        mode: 'updated',
      };
    }

    const createPayload = {
      schoolId,
      academicYearId,
      studentId: input.student.id,
      ...common,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actorUid,
      updatedBy: actorUid,
    };
    await setDoc(docRef, createPayload);
    return {
      record: {
        id,
        ...createPayload,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      mode: 'created',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteHabituationRecord(
  schoolId: string,
  recordId: string
): Promise<void> {
  const path = `${habituationCol(schoolId)}/${recordId}`;
  try {
    await deleteDoc(doc(db, habituationCol(schoolId), recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Batch Import Execution — Writes Directly to Real Existing Collections
// ------------------------------------------------------------------
export interface ExecuteGradeImportParams {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classRoom: ClassRoom;
  category: GradeImportCategory;
  duplicatePolicy: GradeDuplicatePolicy;
  fileName: string;
  fileFormat: 'xlsx' | 'xls' | 'csv';
  sourceNote: string;
  sourceHash: string;
  previewRows: GradeImportPreviewRow[];
  existingAssessment?: Assessment | null;
  newAssessmentMeta?: {
    title: string;
    date: string;
    maxScore: number;
    kktpScore: number;
    weight: number;
    learningObjectiveId: string;
    description: string;
  };
  existingScores: Score[];
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}

export interface ExecuteGradeImportResult {
  batch: GradeImportBatch;
  errors: GradeImportErrorRecord[];
  createdAssessment?: Assessment;
}

function categoryToAssessmentType(category: GradeImportCategory): AssessmentType {
  if (category === 'praktik') return 'praktik';
  if (category === 'proyek') return 'proyek';
  return 'sumatif';
}

export async function executeGradeImportBatch(
  params: ExecuteGradeImportParams
): Promise<ExecuteGradeImportResult> {
  const {
    schoolId,
    academicYearId,
    semester,
    classRoom,
    category,
    duplicatePolicy,
    fileName,
    fileFormat,
    sourceNote,
    sourceHash,
    previewRows,
    existingAssessment,
    newAssessmentMeta,
    existingScores,
    actorUid,
    actorName,
    actorRole,
  } = params;

  const batchId = makeDocId('imp');
  let importedRows = 0;
  let updatedRows = 0;
  let skippedRows = 0;
  let errorRows = 0;
  let targetAssessmentId = existingAssessment?.id || '';
  let targetAssessmentTitle = existingAssessment?.title || '';
  let createdAssessment: Assessment | undefined;

  const errorDrafts: Array<{
    rowNumber: number;
    studentRef: string;
    reason: string;
    severity: 'error' | 'duplicate' | 'warning';
  }> = [];

  // Record validation errors/warnings for traceability
  for (const row of previewRows) {
    const ref = (
      row.matchedStudent?.fullName ||
      row.raw.Nama ||
      row.raw['Nama Peserta Didik'] ||
      row.raw.NISN ||
      `Baris ${row.rowNumber}`
    ).slice(0, 160);
    if (row.severity === 'error') {
      errorRows += 1;
      errorDrafts.push({
        rowNumber: row.rowNumber,
        studentRef: ref,
        reason: row.messages.join(' | ').slice(0, 400) || 'Data tidak valid.',
        severity: 'error',
      });
    } else if (row.severity === 'duplicate') {
      if (duplicatePolicy === 'skip') {
        skippedRows += 1;
      }
      errorDrafts.push({
        rowNumber: row.rowNumber,
        studentRef: ref,
        reason: row.messages.join(' | ').slice(0, 400) || 'Data ganda.',
        severity: 'duplicate',
      });
    } else if (row.severity === 'warning' && row.messages.length > 0) {
      errorDrafts.push({
        rowNumber: row.rowNumber,
        studentRef: ref,
        reason: row.messages.join(' | ').slice(0, 400),
        severity: 'warning',
      });
    }
  }

  const actionableRows = previewRows.filter((r) => {
    if (!r.matchedStudent) return false;
    if (r.severity === 'error') return false;
    if (r.severity === 'duplicate' && duplicatePolicy === 'skip') return false;
    return true;
  });

  if (GRADE_IMPORT_ASSESSMENT_CATEGORIES.includes(category)) {
    let targetAssessment = existingAssessment || null;
    if (!targetAssessment && actionableRows.length > 0) {
      const meta = newAssessmentMeta || {
        title: `Impor ${category.toUpperCase()} - ${classRoom.name}`,
        date: new Date().toISOString().slice(0, 10),
        maxScore: 100,
        kktpScore: 75,
        weight: 10,
        learningObjectiveId: 'umum',
        description: `Dibuat dari impor ${fileName}`,
      };
      targetAssessment = await createAssessment(
        schoolId,
        academicYearId,
        actorUid,
        {
          title: meta.title.trim().slice(0, 160),
          type: categoryToAssessmentType(category),
          classId: classRoom.id,
          semester,
          learningObjectiveId: meta.learningObjectiveId || 'umum',
          date: meta.date,
          maxScore: meta.maxScore,
          kktpScore: meta.kktpScore,
          weight: meta.weight,
          description: (meta.description || `Impor berkas: ${fileName}`).slice(0, 500),
          rubricCriteria: [],
          questionIds: [],
        },
        classRoom
      );
      createdAssessment = targetAssessment;
    }

    if (targetAssessment) {
      targetAssessmentId = targetAssessment.id;
      targetAssessmentTitle = targetAssessment.title;

      // De-duplicate inside actionable list so last row wins on update
      const entryMap = new Map<string, BulkScoreEntry>();
      for (const row of actionableRows) {
        if (!row.matchedStudent || row.parsedScore === null) continue;
        entryMap.set(row.matchedStudent.id, {
          studentId: row.matchedStudent.id,
          studentName: row.matchedStudent.fullName,
          rawScore: row.parsedScore,
          hasRemedial: false,
          remedialScore: 0,
          remedialNote: '',
          enrichmentNote: '',
          feedback: row.notes.slice(0, 500),
          reason: `Impor batch ${batchId} (${fileName})`.slice(0, 200),
        });
      }

      if (entryMap.size > 0) {
        const res = await saveBulkScores(
          schoolId,
          academicYearId,
          targetAssessment,
          Array.from(entryMap.values()),
          existingScores.filter((s) => s.assessmentId === targetAssessment!.id),
          actorUid,
          actorName
        );
        importedRows += res.createdCount;
        updatedRows += res.updatedCount;
        skippedRows += res.skippedCount;
      }
    }
  } else if (category === 'sikap') {
    for (const row of actionableRows) {
      if (!row.matchedStudent || !row.parsedAspectCode) continue;
      const aspectMeta = ATTITUDE_ASPECT_MAP[row.parsedAspectCode];
      const obsInput = {
        semester,
        classId: classRoom.id,
        studentId: row.matchedStudent.id,
        aspectType: aspectMeta.type,
        aspectCode: row.parsedAspectCode,
        indicatorId: 'impor-excel',
        observationDate: row.parsedDate,
        observationType: 'observasi_langsung' as const,
        context: (row.notes || `Impor ${fileName}`).slice(0, 250),
        factualEvidence: row.evidence.slice(0, 1000),
        score: (row.isBtd ? null : row.parsedScore) as 1 | 2 | 3 | 4 | null,
        status: (row.isBtd ? 'btd' : 'scored') as 'scored' | 'btd',
        changeReason: `Impor batch ${batchId}`.slice(0, 250),
      };
      const meta = {
        studentName: row.matchedStudent.fullName,
        className: classRoom.name,
        grade: classRoom.grade,
        indicatorText: (row.raw.Indikator || aspectMeta.description).slice(0, 300),
        observerName: actorName,
      };
      try {
        if (row.existingDuplicateId && duplicatePolicy === 'update') {
          await updateAttitudeObservation(
            schoolId,
            row.existingDuplicateId,
            actorUid,
            obsInput,
            meta
          );
          updatedRows += 1;
        } else {
          await createAttitudeObservation(
            schoolId,
            academicYearId,
            actorUid,
            obsInput,
            meta
          );
          importedRows += 1;
        }
      } catch (err) {
        errorRows += 1;
        errorDrafts.push({
          rowNumber: row.rowNumber,
          studentRef: row.matchedStudent.fullName,
          reason: err instanceof Error ? err.message.slice(0, 400) : 'Gagal menyimpan observasi sikap.',
          severity: 'error',
        });
      }
    }
  } else if (category === 'tahfidz') {
    for (const row of actionableRows) {
      if (
        !row.matchedStudent ||
        !row.parsedSurahNumber ||
        !row.parsedStartVerse ||
        !row.parsedEndVerse ||
        !row.parsedTahfidzScores
      ) {
        continue;
      }
      const thfInput = {
        studentId: row.matchedStudent.id,
        targetId: '',
        semester,
        date: row.parsedDate,
        entryType: 'setoran' as const,
        surahNumber: row.parsedSurahNumber,
        startVerse: row.parsedStartVerse,
        endVerse: row.parsedEndVerse,
        fluencyScore: level4ToScore100(row.parsedTahfidzScores.fluency),
        accuracyScore: level4ToScore100(row.parsedTahfidzScores.accuracy),
        tajwidScore: level4ToScore100(row.parsedTahfidzScores.tajwid),
        makhrajScore: level4ToScore100(row.parsedTahfidzScores.makhraj),
        adabScore: level4ToScore100(row.parsedTahfidzScores.adab),
        notes: row.notes.slice(0, 600),
        examinerName: actorName.trim().slice(0, 120) || 'Guru PAI',
      };
      try {
        if (row.existingDuplicateId && duplicatePolicy === 'update') {
          await updateTahfidzRecord(
            schoolId,
            row.existingDuplicateId,
            actorUid,
            thfInput,
            row.matchedStudent,
            classRoom
          );
          updatedRows += 1;
        } else {
          await createTahfidzRecord(
            schoolId,
            academicYearId,
            actorUid,
            thfInput,
            row.matchedStudent,
            classRoom
          );
          importedRows += 1;
        }
      } catch (err) {
        errorRows += 1;
        errorDrafts.push({
          rowNumber: row.rowNumber,
          studentRef: row.matchedStudent.fullName,
          reason: err instanceof Error ? err.message.slice(0, 400) : 'Gagal menyimpan setoran tahfidz.',
          severity: 'error',
        });
      }
    }
  } else if (category === 'kedisiplinan') {
    for (const row of actionableRows) {
      if (!row.matchedStudent || !row.parsedDiscipline) continue;
      try {
        const res = await saveDisciplineRecord(
          schoolId,
          academicYearId,
          actorUid,
          {
            semester,
            classRoom,
            student: row.matchedStudent,
            date: row.parsedDate,
            hadirCount: row.parsedDiscipline.hadir,
            sakitCount: row.parsedDiscipline.sakit,
            izinCount: row.parsedDiscipline.izin,
            alphaCount: row.parsedDiscipline.alpha,
            lateCount: row.parsedDiscipline.late,
            orderlinessScore: row.parsedDiscipline.orderlinessScore,
            agreementScore: row.parsedDiscipline.agreementScore,
            disciplineNotes: row.notes,
            source: 'import',
            importBatchId: batchId,
          },
          duplicatePolicy === 'create_new' ? makeDocId('dsc') : undefined
        );
        if (res.mode === 'updated') updatedRows += 1;
        else importedRows += 1;
      } catch (err) {
        errorRows += 1;
        errorDrafts.push({
          rowNumber: row.rowNumber,
          studentRef: row.matchedStudent.fullName,
          reason: err instanceof Error ? err.message.slice(0, 400) : 'Gagal menyimpan kedisiplinan.',
          severity: 'error',
        });
      }
    }
  } else if (category === 'pembiasaan') {
    for (const row of actionableRows) {
      if (!row.matchedStudent || !row.parsedHabituation) continue;
      try {
        const res = await saveHabituationRecord(
          schoolId,
          academicYearId,
          actorUid,
          {
            semester,
            classRoom,
            student: row.matchedStudent,
            activityName: row.parsedHabituation.activityName,
            date: row.parsedDate,
            participationStatus: row.parsedHabituation.participationStatus,
            frequency: row.parsedHabituation.frequency,
            qualityScore: row.parsedHabituation.qualityScore,
            notes: row.notes,
            source: 'import',
            importBatchId: batchId,
          },
          duplicatePolicy === 'create_new' ? makeDocId('hab') : undefined
        );
        if (res.mode === 'updated') updatedRows += 1;
        else importedRows += 1;
      } catch (err) {
        errorRows += 1;
        errorDrafts.push({
          rowNumber: row.rowNumber,
          studentRef: row.matchedStudent.fullName,
          reason: err instanceof Error ? err.message.slice(0, 400) : 'Gagal menyimpan pembiasaan.',
          severity: 'error',
        });
      }
    }
  }

  const validRows = previewRows.filter(
    (r) => r.severity === 'valid' || r.severity === 'warning'
  ).length;
  const status = errorRows > 0 ? 'partial' : 'completed';

  const batchPayload = {
    schoolId,
    academicYearId,
    semester,
    classId: classRoom.id,
    className: classRoom.name.trim().slice(0, 40),
    category,
    targetAssessmentId: targetAssessmentId.slice(0, 128),
    targetAssessmentTitle: targetAssessmentTitle.slice(0, 160),
    fileName: fileName.trim().slice(0, 200) || 'impor.xlsx',
    fileFormat,
    sourceNote: sourceNote.trim().slice(0, 300),
    sourceHash: sourceHash.slice(0, 120),
    duplicatePolicy,
    totalRows: Math.min(500, previewRows.length),
    validRows: Math.min(500, validRows),
    importedRows: Math.min(500, importedRows),
    updatedRows: Math.min(500, updatedRows),
    skippedRows: Math.min(500, skippedRows),
    errorRows: Math.min(500, errorRows),
    status: status as 'completed' | 'partial',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actorUid,
    updatedBy: actorUid,
  };

  try {
    await setDoc(doc(db, batchesCol(schoolId), batchId), batchPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${batchesCol(schoolId)}/${batchId}`);
  }

  // Persist error/warning/duplicate log rows in safe chunks
  const savedErrors: GradeImportErrorRecord[] = [];
  const ERR_CHUNK = 300;
  for (let i = 0; i < errorDrafts.length; i += ERR_CHUNK) {
    const chunk = errorDrafts.slice(i, i + ERR_CHUNK);
    const wb = writeBatch(db);
    for (const draft of chunk) {
      const errId = makeDocId('ierr');
      const errData = {
        schoolId,
        academicYearId,
        batchId,
        rowNumber: Math.max(1, Math.min(1000, draft.rowNumber)),
        studentRef: draft.studentRef.slice(0, 160),
        reason: draft.reason.slice(0, 400),
        severity: draft.severity,
        createdAt: serverTimestamp(),
        createdBy: actorUid,
      };
      wb.set(doc(db, errorsCol(schoolId), errId), errData);
      savedErrors.push({
        id: errId,
        ...errData,
        createdAt: new Date(),
      });
    }
    try {
      await wb.commit();
    } catch (error) {
      console.warn('Gagal menyimpan sebagian log error impor:', error);
    }
  }

  await recordAuditLog({
    schoolId,
    academicYearId,
    actorUid,
    actorName,
    actorRole,
    action: 'grade_import',
    entityType: 'gradeImportBatch',
    entityId: batchId,
    summary: `Impor ${category} ${classRoom.name} (${importedRows} baru, ${updatedRows} diperbarui, ${skippedRows} dilewati, ${errorRows} error) dari ${fileName}`,
  });

  return {
    batch: {
      id: batchId,
      ...batchPayload,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    errors: savedErrors,
    createdAssessment,
  };
}
