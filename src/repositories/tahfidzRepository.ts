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
import { generateClientTxId, hasVersionConflict, toMillis } from '../utils/syncLogic';
import { getSurahMeta } from '../utils/quranSurahs';
import { computeTahfidzEvaluation } from '../utils/tahfidzUtils';
import {
  formatTargetSummary,
  getDefaultTahfidzPrograms,
  inferProgramIdForRange,
  mergeProgramsWithDefaults,
} from '../utils/tahfidzProgramUtils';
import type {
  ClassRoom,
  Student,
  TahfidzPracticeNote,
  TahfidzProgram,
  TahfidzRecord,
  TahfidzRecordFormInput,
  TahfidzStageStatus,
  TahfidzStageVerification,
  TahfidzTarget,
  TahfidzTargetFormInput,
  TahfidzTargetHistoryEntry,
} from '../types';

function targetColPath(schoolId: string) {
  return `schools/${schoolId}/tahfidzTargets`;
}
function targetHistoryColPath(schoolId: string, targetId: string) {
  return `schools/${schoolId}/tahfidzTargets/${targetId}/history`;
}
function programColPath(schoolId: string) {
  return `schools/${schoolId}/tahfidzPrograms`;
}
function stageVerificationColPath(schoolId: string) {
  return `schools/${schoolId}/tahfidzStageVerifications`;
}
function practiceNoteColPath(schoolId: string) {
  return `schools/${schoolId}/tahfidzPracticeNotes`;
}
function recordColPath(schoolId: string) {
  return `schools/${schoolId}/tahfidzRecords`;
}

function makeDocId(prefix: string): string {
  return `${prefix}-${generateClientTxId().slice(0, 12)}`;
}

async function appendTargetHistory(params: {
  schoolId: string;
  targetId: string;
  action: TahfidzTargetHistoryEntry['action'];
  previousSummary: string;
  nextSummary: string;
  reason: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const path = targetHistoryColPath(params.schoolId, params.targetId);
  const histId = makeDocId('thh');
  try {
    await setDoc(doc(db, path, histId), {
      schoolId: params.schoolId,
      targetId: params.targetId,
      action: params.action,
      previousSummary: params.previousSummary.slice(0, 300),
      nextSummary: params.nextSummary.slice(0, 300),
      reason: params.reason.trim().slice(0, 250) || '-',
      actorUid: params.actorUid,
      actorName: (params.actorName || 'Guru PAI').trim().slice(0, 120),
      createdAtIso: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Gagal mencatat riwayat perubahan target tahfidz:', err);
  }
}

function resolveJuzNumber(programId: string): number | null {
  if (programId === 'juz-30') return 30;
  if (programId === 'juz-29') return 29;
  if (programId === 'juz-1') return 1;
  return null;
}

// ------------------------------------------------------------------
// Tahfidz Programs (Juz 30 -> Juz 29 -> Juz 1 -> Custom Development)
// ------------------------------------------------------------------
export async function listTahfidzPrograms(schoolId: string): Promise<TahfidzProgram[]> {
  const path = programColPath(schoolId);
  try {
    const q = query(collection(db, path), where('schoolId', '==', schoolId), limit(30));
    const snap = await getDocs(q);
    const custom = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TahfidzProgram, 'id'>),
    }));
    return mergeProgramsWithDefaults(schoolId, custom);
  } catch (err) {
    console.warn('Memakai daftar program Tahfidz default:', err);
    return getDefaultTahfidzPrograms(schoolId);
  }
}

export async function saveTahfidzProgram(
  schoolId: string,
  actorUid: string,
  program: Omit<TahfidzProgram, 'schoolId' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>
): Promise<void> {
  const path = programColPath(schoolId);
  const docRef = doc(db, path, program.id);
  try {
    const existing = await getDoc(docRef);
    const base = {
      schoolId,
      name: program.name.trim().slice(0, 120),
      shortLabel: program.shortLabel.trim().slice(0, 30),
      juzNumber: program.juzNumber,
      orderIndex: Math.round(program.orderIndex),
      stageLabel: program.stageLabel,
      prerequisiteProgramId: program.prerequisiteProgramId || null,
      description: program.description.trim().slice(0, 300),
      isDefault: Boolean(program.isDefault),
      isActive: Boolean(program.isActive),
      segments: program.segments.slice(0, 120),
      totalVerses: Math.round(program.totalVerses),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    };
    if (existing.exists()) {
      await updateDoc(docRef, base);
    } else {
      await setDoc(docRef, {
        ...base,
        createdAt: serverTimestamp(),
        createdBy: actorUid,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${program.id}`);
  }
}

// ------------------------------------------------------------------
// Tahfidz Targets (Flexible Class & Student Targets + Immutable History)
// ------------------------------------------------------------------
export async function listTahfidzTargets(
  schoolId: string,
  academicYearId: string
): Promise<TahfidzTarget[]> {
  const path = targetColPath(schoolId);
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
        ...(d.data() as Omit<TahfidzTarget, 'id'>),
      }))
      .sort((a, b) => {
        if ((a.isActive === false) !== (b.isActive === false)) return a.isActive === false ? 1 : -1;
        if (a.grade !== b.grade) return a.grade - b.grade;
        if (a.surahNumber !== b.surahNumber) return b.surahNumber - a.surahNumber;
        return a.startVerse - b.startVerse;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listTahfidzTargetHistory(
  schoolId: string,
  targetId: string
): Promise<TahfidzTargetHistoryEntry[]> {
  const path = targetHistoryColPath(schoolId, targetId);
  try {
    const q = query(collection(db, path), where('schoolId', '==', schoolId), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TahfidzTargetHistoryEntry, 'id'>),
      }))
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTahfidzTarget(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: TahfidzTargetFormInput,
  classRoom: ClassRoom,
  student: Student | null,
  actorName = 'Guru PAI'
): Promise<TahfidzTarget> {
  const surah = getSurahMeta(input.surahNumber);
  if (!surah) throw new Error('Nomor surah tidak valid.');

  const path = targetColPath(schoolId);
  const id = makeDocId('tgt');
  const startVerse = Math.round(input.startVerse);
  const endVerse = Math.round(input.endVerse);
  const programId =
    input.programId?.trim() || inferProgramIdForRange(surah.surahNumber, startVerse, endVerse);
  const isPublished = input.isPublished !== false;
  const nowIso = new Date().toISOString();
  const reason = (input.changeReason || 'Penetapan target baru').trim().slice(0, 250);

  const payload = {
    schoolId,
    academicYearId,
    scope: input.scope,
    classId: classRoom.id,
    className: classRoom.name,
    grade: classRoom.grade,
    phase: classRoom.phase,
    studentId: input.scope === 'student' && student ? student.id : '',
    studentName: input.scope === 'student' && student ? student.fullName : '',
    semester: input.semester,
    surahNumber: surah.surahNumber,
    surahName: surah.nameLatin,
    startVerse,
    endVerse,
    verseCount: endVerse - startVerse + 1,
    dueDate: input.dueDate.trim(),
    notes: input.notes.trim(),
    programId,
    juzNumber: resolveJuzNumber(programId),
    targetKind: input.targetKind || 'reguler',
    targetStatus: 'belum_dimulai' as const,
    isActive: true,
    isPublished,
    publishedAtIso: isPublished ? nowIso : '',
    isNextMemorization: Boolean(input.isNextMemorization),
    guidance: (input.guidance || '').trim().slice(0, 400),
    periodLabel: (input.periodLabel || '').trim().slice(0, 80),
    replacesTargetId: (input.replacesTargetId || '').trim().slice(0, 80),
    deactivatedAtIso: '',
    deactivatedReason: '',
    revisionCount: 1,
    lastChangeReason: reason,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actorUid,
    updatedBy: actorUid,
  };
  try {
    await setDoc(doc(db, path, id), payload);
    await appendTargetHistory({
      schoolId,
      targetId: id,
      action: 'create',
      previousSummary: '-',
      nextSummary: formatTargetSummary(payload),
      reason,
      actorUid,
      actorName,
    });
    return { id, ...payload, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${id}`);
  }
}

export interface TahfidzBatchTargetItem {
  surahNumber: number;
  startVerse: number;
  endVerse: number;
  programId?: string;
}

export async function createTahfidzTargetsBatch(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  baseInput: Omit<TahfidzTargetFormInput, 'surahNumber' | 'startVerse' | 'endVerse'>,
  items: TahfidzBatchTargetItem[],
  classRoom: ClassRoom,
  student: Student | null,
  existingTargets: TahfidzTarget[],
  actorName = 'Guru PAI'
): Promise<{ created: TahfidzTarget[]; skippedCount: number }> {
  const created: TahfidzTarget[] = [];
  let skippedCount = 0;

  const activeKeys = new Set<string>();
  for (const t of existingTargets) {
    if (t.isActive === false) continue;
    if (t.scope !== baseInput.scope || t.classId !== classRoom.id) continue;
    const tStu = t.scope === 'student' ? t.studentId || '' : '';
    const targetStu = baseInput.scope === 'student' && student ? student.id : '';
    if (tStu !== targetStu) continue;
    activeKeys.add(`${t.surahNumber}:${t.startVerse}:${t.endVerse}`);
  }

  for (const item of items) {
    const startVerse = Math.round(item.startVerse);
    const endVerse = Math.round(item.endVerse);
    const key = `${item.surahNumber}:${startVerse}:${endVerse}`;
    if (activeKeys.has(key)) {
      skippedCount += 1;
      continue;
    }
    const input: TahfidzTargetFormInput = {
      ...baseInput,
      programId: item.programId || baseInput.programId,
      surahNumber: item.surahNumber,
      startVerse,
      endVerse,
      isNextMemorization: false,
    };
    const docCreated = await createTahfidzTarget(
      schoolId,
      academicYearId,
      actorUid,
      input,
      classRoom,
      student,
      actorName
    );
    created.push(docCreated);
    activeKeys.add(key);
  }

  return { created, skippedCount };
}

export async function updateTahfidzTarget(
  schoolId: string,
  targetId: string,
  actorUid: string,
  input: TahfidzTargetFormInput,
  classRoom: ClassRoom,
  student: Student | null,
  previousTarget?: TahfidzTarget | null,
  actorName = 'Guru PAI'
): Promise<void> {
  const surah = getSurahMeta(input.surahNumber);
  if (!surah) throw new Error('Nomor surah tidak valid.');

  const path = `${targetColPath(schoolId)}/${targetId}`;
  const startVerse = Math.round(input.startVerse);
  const endVerse = Math.round(input.endVerse);
  const programId =
    input.programId?.trim() || inferProgramIdForRange(surah.surahNumber, startVerse, endVerse);
  const isPublished =
    input.isPublished !== undefined
      ? input.isPublished
      : previousTarget?.isPublished !== false;
  const nowIso = new Date().toISOString();
  const reason = (input.changeReason || 'Penyesuaian target oleh guru').trim().slice(0, 250);
  const nextRevision = Math.min(200, (previousTarget?.revisionCount || 1) + 1);

  const patch = {
    scope: input.scope,
    classId: classRoom.id,
    className: classRoom.name,
    grade: classRoom.grade,
    phase: classRoom.phase,
    studentId: input.scope === 'student' && student ? student.id : '',
    studentName: input.scope === 'student' && student ? student.fullName : '',
    semester: input.semester,
    surahNumber: surah.surahNumber,
    surahName: surah.nameLatin,
    startVerse,
    endVerse,
    verseCount: endVerse - startVerse + 1,
    dueDate: input.dueDate.trim(),
    notes: input.notes.trim(),
    programId,
    juzNumber: resolveJuzNumber(programId),
    targetKind: input.targetKind || previousTarget?.targetKind || 'reguler',
    isPublished,
    publishedAtIso: isPublished
      ? previousTarget?.publishedAtIso || nowIso
      : '',
    isNextMemorization:
      input.isNextMemorization !== undefined
        ? input.isNextMemorization
        : Boolean(previousTarget?.isNextMemorization),
    guidance: (input.guidance ?? previousTarget?.guidance ?? '').trim().slice(0, 400),
    periodLabel: (input.periodLabel ?? previousTarget?.periodLabel ?? '').trim().slice(0, 80),
    replacesTargetId: (input.replacesTargetId ?? previousTarget?.replacesTargetId ?? '')
      .trim()
      .slice(0, 80),
    revisionCount: nextRevision,
    lastChangeReason: reason,
    updatedAt: serverTimestamp(),
    updatedBy: actorUid,
  };
  try {
    await updateDoc(doc(db, targetColPath(schoolId), targetId), patch);
    await appendTargetHistory({
      schoolId,
      targetId,
      action: 'update',
      previousSummary: previousTarget ? formatTargetSummary(previousTarget) : 'Target sebelumnya',
      nextSummary: formatTargetSummary({
        ...patch,
        isActive: previousTarget?.isActive !== false,
      }),
      reason,
      actorUid,
      actorName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setTahfidzTargetActive(
  schoolId: string,
  target: TahfidzTarget,
  nextActive: boolean,
  reason: string,
  actorUid: string,
  actorName = 'Guru PAI'
): Promise<void> {
  const path = `${targetColPath(schoolId)}/${target.id}`;
  const cleanReason = reason.trim().slice(0, 250) || (nextActive ? 'Diaktifkan kembali' : 'Dinonaktifkan');
  try {
    await updateDoc(doc(db, targetColPath(schoolId), target.id), {
      isActive: nextActive,
      deactivatedAtIso: nextActive ? '' : new Date().toISOString(),
      deactivatedReason: nextActive ? '' : cleanReason,
      revisionCount: Math.min(200, (target.revisionCount || 1) + 1),
      lastChangeReason: cleanReason,
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
    await appendTargetHistory({
      schoolId,
      targetId: target.id,
      action: nextActive ? 'reactivate' : 'deactivate',
      previousSummary: formatTargetSummary(target),
      nextSummary: formatTargetSummary({ ...target, isActive: nextActive }),
      reason: cleanReason,
      actorUid,
      actorName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setTahfidzTargetPublished(
  schoolId: string,
  target: TahfidzTarget,
  nextPublished: boolean,
  actorUid: string,
  actorName = 'Guru PAI'
): Promise<void> {
  const path = `${targetColPath(schoolId)}/${target.id}`;
  const reason = nextPublished
    ? 'Dipublikasikan ke Portal Orang Tua'
    : 'Dikembalikan menjadi draf internal guru';
  try {
    await updateDoc(doc(db, targetColPath(schoolId), target.id), {
      isPublished: nextPublished,
      publishedAtIso: nextPublished ? new Date().toISOString() : '',
      revisionCount: Math.min(200, (target.revisionCount || 1) + 1),
      lastChangeReason: reason,
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
    await appendTargetHistory({
      schoolId,
      targetId: target.id,
      action: nextPublished ? 'publish' : 'unpublish',
      previousSummary: formatTargetSummary(target),
      nextSummary: formatTargetSummary({ ...target, isPublished: nextPublished }),
      reason,
      actorUid,
      actorName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markTahfidzTargetAsNext(
  schoolId: string,
  target: TahfidzTarget,
  sameStudentTargets: TahfidzTarget[],
  actorUid: string,
  actorName = 'Guru PAI'
): Promise<void> {
  const col = targetColPath(schoolId);
  try {
    // Clear previous `isNextMemorization` flag on other student-scoped targets for the same child
    if (target.scope === 'student' && target.studentId) {
      for (const other of sameStudentTargets) {
        if (
          other.id !== target.id &&
          other.scope === 'student' &&
          other.studentId === target.studentId &&
          other.isNextMemorization
        ) {
          await updateDoc(doc(db, col, other.id), {
            isNextMemorization: false,
            updatedAt: serverTimestamp(),
            updatedBy: actorUid,
          });
        }
      }
    }
    await updateDoc(doc(db, col, target.id), {
      isNextMemorization: true,
      revisionCount: Math.min(200, (target.revisionCount || 1) + 1),
      lastChangeReason: 'Ditetapkan sebagai Hafalan Berikutnya oleh guru',
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
    await appendTargetHistory({
      schoolId,
      targetId: target.id,
      action: 'set_next',
      previousSummary: formatTargetSummary(target),
      nextSummary: `${formatTargetSummary(target)} · [Hafalan Berikutnya]`,
      reason: 'Ditetapkan sebagai Hafalan Berikutnya oleh guru',
      actorUid,
      actorName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${col}/${target.id}`);
  }
}

export async function deleteTahfidzTarget(
  schoolId: string,
  targetId: string
): Promise<void> {
  const path = `${targetColPath(schoolId)}/${targetId}`;
  try {
    await deleteDoc(doc(db, targetColPath(schoolId), targetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Juz Stage Verifications (Strict teacher gate: Juz 30 -> Juz 29 -> Juz 1)
// ------------------------------------------------------------------
export async function listTahfidzStageVerifications(
  schoolId: string
): Promise<TahfidzStageVerification[]> {
  const path = stageVerificationColPath(schoolId);
  try {
    const q = query(collection(db, path), where('schoolId', '==', schoolId), limit(400));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TahfidzStageVerification, 'id'>),
    }));
  } catch (error) {
    console.warn('Gagal memuat verifikasi tahap juz:', error);
    return [];
  }
}

export async function saveTahfidzStageVerification(params: {
  schoolId: string;
  academicYearId: string;
  student: Pick<Student, 'id' | 'fullName'>;
  classRoom: Pick<ClassRoom, 'id' | 'name'>;
  program: Pick<TahfidzProgram, 'id' | 'name' | 'juzNumber'>;
  status: TahfidzStageStatus;
  completenessOk: boolean;
  qualityNote: string;
  fluencyNote: string;
  accuracyNote: string;
  tajwidMakhrajNote: string;
  murajaahNote: string;
  decisionNotes: string;
  verifiedDate: string;
  actorUid: string;
  actorName: string;
}): Promise<TahfidzStageVerification> {
  const {
    schoolId,
    academicYearId,
    student,
    classRoom,
    program,
    status,
    completenessOk,
    qualityNote,
    fluencyNote,
    accuracyNote,
    tajwidMakhrajNote,
    murajaahNote,
    decisionNotes,
    verifiedDate,
    actorUid,
    actorName,
  } = params;

  const id = `tsv-${student.id}-${program.id}`.slice(0, 120);
  const path = stageVerificationColPath(schoolId);
  const ref = doc(db, path, id);
  const nowIso = new Date().toISOString();

  try {
    const existing = await getDoc(ref);
    const prevRev = existing.exists() ? Number(existing.data().revisionCount || 1) : 0;
    const payload = {
      schoolId,
      academicYearId,
      studentId: student.id,
      studentName: student.fullName.trim().slice(0, 150),
      classId: classRoom.id,
      className: classRoom.name.trim().slice(0, 40),
      programId: program.id,
      programName: program.name.trim().slice(0, 120),
      juzNumber: program.juzNumber,
      status,
      completenessOk: Boolean(completenessOk),
      qualityNote: qualityNote.trim().slice(0, 300),
      fluencyNote: fluencyNote.trim().slice(0, 300),
      accuracyNote: accuracyNote.trim().slice(0, 300),
      tajwidMakhrajNote: tajwidMakhrajNote.trim().slice(0, 300),
      murajaahNote: murajaahNote.trim().slice(0, 300),
      decisionNotes: decisionNotes.trim().slice(0, 400),
      verifiedDate: verifiedDate.trim(),
      verifiedByUid: actorUid,
      verifiedByName: (actorName || 'Guru PAI').trim().slice(0, 120),
      verifiedAtIso: nowIso,
      revisionCount: Math.min(100, prevRev + 1),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    };

    let existingCreatedBy = actorUid;
    let existingCreatedAt: TahfidzStageVerification['createdAt'] = new Date();
    if (existing.exists()) {
      const existingData = existing.data();
      existingCreatedBy = typeof existingData.createdBy === 'string' && existingData.createdBy ? existingData.createdBy : actorUid;
      existingCreatedAt = (existingData.createdAt as TahfidzStageVerification['createdAt']) ?? new Date();
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        createdBy: actorUid,
      });
    }
    return {
      id,
      ...payload,
      createdAt: existingCreatedAt,
      createdBy: existingCreatedBy,
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${id}`);
  }
}

// ------------------------------------------------------------------
// Parent Home-Practice Notes (Read-only for teachers)
// ------------------------------------------------------------------
export async function listTahfidzPracticeNotes(
  schoolId: string,
  academicYearId: string
): Promise<TahfidzPracticeNote[]> {
  const path = practiceNoteColPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TahfidzPracticeNote, 'id'>),
    }));
  } catch (err) {
    console.warn('Gagal memuat info kesiapan latihan rumah:', err);
    return [];
  }
}

// ------------------------------------------------------------------
// Tahfidz Records (Setoran & Murajaah — No Hard Delete)
// ------------------------------------------------------------------
export async function listTahfidzRecords(
  schoolId: string,
  academicYearId: string
): Promise<TahfidzRecord[]> {
  const path = recordColPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(800)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TahfidzRecord, 'id'>),
      }))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.studentName.localeCompare(b.studentName);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function makeTahfidzRecordId(): string {
  return makeDocId('thf');
}

export async function createTahfidzRecord(
  schoolId: string,
  academicYearId: string,
  actorUid: string,
  input: TahfidzRecordFormInput,
  student: Pick<Student, 'id' | 'fullName'>,
  classRoom: Pick<ClassRoom, 'id' | 'name' | 'grade' | 'phase'>,
  options?: { customId?: string; skipIfExists?: boolean }
): Promise<TahfidzRecord> {
  const surah = getSurahMeta(input.surahNumber);
  if (!surah) throw new Error('Nomor surah tidak valid.');

  const path = recordColPath(schoolId);
  const id = options?.customId || makeDocId('thf');
  const startVerse = Math.round(input.startVerse);
  const endVerse = Math.round(input.endVerse);
  const fluencyScore = Math.round(input.fluencyScore);
  const accuracyScore = Math.round(input.accuracyScore);
  const tajwidScore = Math.round(input.tajwidScore);
  const makhrajScore = Math.round(input.makhrajScore);
  const adabScore = Math.round(input.adabScore);
  const evalResult = computeTahfidzEvaluation(
    fluencyScore,
    accuracyScore,
    tajwidScore,
    makhrajScore,
    adabScore
  );

  const payload = {
    schoolId,
    academicYearId,
    studentId: student.id,
    studentName: student.fullName.trim().slice(0, 150),
    classId: classRoom.id,
    className: classRoom.name,
    grade: classRoom.grade,
    phase: classRoom.phase,
    semester: input.semester,
    targetId: input.targetId.trim(),
    date: input.date.trim(),
    entryType: input.entryType,
    surahNumber: surah.surahNumber,
    surahName: surah.nameLatin,
    startVerse,
    endVerse,
    verseCount: endVerse - startVerse + 1,
    fluencyScore,
    accuracyScore,
    tajwidScore,
    makhrajScore,
    adabScore,
    averageScore: evalResult.averageScore,
    predicate: evalResult.predicate,
    status: evalResult.status,
    notes: input.notes.trim(),
    examinerName: input.examinerName.trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actorUid,
    updatedBy: actorUid,
  };
  try {
    if (options?.skipIfExists) {
      try {
        const existingSnap = await getDoc(doc(db, path, id));
        if (existingSnap.exists()) {
          return {
            id: existingSnap.id,
            ...(existingSnap.data() as Omit<TahfidzRecord, 'id'>),
          };
        }
      } catch {
        // Dokumen baru belum ada; lanjutkan langsung ke setDoc (divalidasi oleh allow create).
      }
    }
    await setDoc(doc(db, path, id), payload);
    return { id, ...payload, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${id}`);
  }
}

export async function updateTahfidzRecord(
  schoolId: string,
  recordId: string,
  actorUid: string,
  input: TahfidzRecordFormInput,
  student: Pick<Student, 'id' | 'fullName'>,
  classRoom: Pick<ClassRoom, 'id' | 'name' | 'grade' | 'phase'>,
  baseUpdatedAtMs?: number
): Promise<void> {
  const surah = getSurahMeta(input.surahNumber);
  if (!surah) throw new Error('Nomor surah tidak valid.');

  const path = `${recordColPath(schoolId)}/${recordId}`;
  const startVerse = Math.round(input.startVerse);
  const endVerse = Math.round(input.endVerse);
  const fluencyScore = Math.round(input.fluencyScore);
  const accuracyScore = Math.round(input.accuracyScore);
  const tajwidScore = Math.round(input.tajwidScore);
  const makhrajScore = Math.round(input.makhrajScore);
  const adabScore = Math.round(input.adabScore);
  const evalResult = computeTahfidzEvaluation(
    fluencyScore,
    accuracyScore,
    tajwidScore,
    makhrajScore,
    adabScore
  );

  try {
    if (baseUpdatedAtMs) {
      const snap = await getDoc(doc(db, recordColPath(schoolId), recordId));
      if (snap.exists()) {
        const remoteMs = toMillis(snap.data().updatedAt);
        if (hasVersionConflict(remoteMs, baseUpdatedAtMs)) {
          throw new Error(
            'Konflik data terdeteksi: catatan setoran ini baru saja diubah dari perangkat lain. Muat ulang riwayat terlebih dahulu.'
          );
        }
      }
    }
    await updateDoc(doc(db, recordColPath(schoolId), recordId), {
      studentName: student.fullName.trim().slice(0, 150),
      classId: classRoom.id,
      className: classRoom.name,
      grade: classRoom.grade,
      phase: classRoom.phase,
      semester: input.semester,
      targetId: input.targetId.trim(),
      date: input.date.trim(),
      entryType: input.entryType,
      surahNumber: surah.surahNumber,
      surahName: surah.nameLatin,
      startVerse,
      endVerse,
      verseCount: endVerse - startVerse + 1,
      fluencyScore,
      accuracyScore,
      tajwidScore,
      makhrajScore,
      adabScore,
      averageScore: evalResult.averageScore,
      predicate: evalResult.predicate,
      status: evalResult.status,
      notes: input.notes.trim(),
      examinerName: input.examinerName.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
