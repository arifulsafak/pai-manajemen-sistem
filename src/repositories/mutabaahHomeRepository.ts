import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId, toMillis } from '../utils/syncLogic';
import { makeMutabaahRecordId } from '../utils/mutabaahUtils';
import { formatMutabaahRecordSnapshot } from '../utils/mutabaahRecapUtils';
import {
  countDraftMatrixCodes,
  makeMutabaahHomeReportId,
} from '../utils/mutabaahHomeUtils';
import type { MutabaahActorContext } from './mutabaahRepository';
import type {
  ClassRoom,
  MutabaahAchievementCode,
  MutabaahHomeReport,
  MutabaahHomeReportStatus,
  MutabaahIndicator,
  MutabaahRecord,
  SemesterType,
  Student,
} from '../types';

function homeReportsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahHomeReports`;
}

function recordsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahRecords`;
}

function changeLogsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahChangeLogs`;
}

export async function listMutabaahHomeReports(
  schoolId: string,
  academicYearId: string,
  maxItems = 1000
): Promise<MutabaahHomeReport[]> {
  const path = homeReportsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(Math.max(1, Math.min(2000, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MutabaahHomeReport, 'id'>),
      }))
      .sort((a, b) => {
        if (a.weekStart !== b.weekStart) return b.weekStart.localeCompare(a.weekStart);
        return (toMillis(b.updatedAt) || 0) - (toMillis(a.updatedAt) || 0);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SavePrintedCardParams {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classRoom: ClassRoom;
  student: Student;
  weekStart: string;
  weekEnd: string;
  receivedDate: string;
  cardReference: string;
  summaryNotes: string;
  targetStatus: 'draft' | 'masuk';
  indicators: MutabaahIndicator[];
  /** Key format: `${indicatorId}|${isoDate}`. Null or omitted means unmonitored (NOT saved as BELUM). */
  matrixValues: Record<string, MutabaahAchievementCode | null>;
  existingRecords: MutabaahRecord[];
  actor: MutabaahActorContext;
  familyAccountId?: string;
  familyCode?: string;
  changeReason?: string;
}

/**
 * Atomically saves a printed home monitoring card (KARTU_CETAK):
 * - Saves/updates each filled daily record with observationSource = 'KARTU_CETAK' and location = 'rumah'
 * - Leaves empty/unmonitored slots strictly unrecorded (never equated with BELUM)
 * - Upserts one deterministic weekly home report (preventing duplicates with PORTAL_ORANG_TUA)
 * - Appends immutable mutabaahChangeLogs entries for every changed daily record
 */
export async function savePrintedCardHomeReport(
  params: SavePrintedCardParams
): Promise<{ reportId: string; savedRecords: number }> {
  const {
    schoolId,
    academicYearId,
    semester,
    classRoom,
    student,
    weekStart,
    weekEnd,
    receivedDate,
    cardReference,
    summaryNotes,
    targetStatus,
    indicators,
    matrixValues,
    existingRecords,
    actor,
    familyAccountId,
    familyCode,
    changeReason,
  } = params;

  const reportId = makeMutabaahHomeReportId(academicYearId, student.id, weekStart);
  const reportRef = doc(db, homeReportsCol(schoolId), reportId);
  const docPath = `${homeReportsCol(schoolId)}/${reportId}`;

  try {
    const existingRepSnap = await getDoc(reportRef);
    const existingRep = existingRepSnap.exists()
      ? (existingRepSnap.data() as MutabaahHomeReport)
      : null;

    if (existingRep) {
      if (existingRep.isLocked) {
        throw new Error(
          'Laporan ini sudah diverifikasi dan terkunci. Admin harus membukanya kembali terlebih dahulu.'
        );
      }
      if (existingRep.channel === 'PORTAL_ORANG_TUA') {
        throw new Error(
          'Laporan pekan ini sudah masuk melalui Portal Orang Tua (HP). Tidak boleh membuat duplikat Kartu Cetak.'
        );
      }
    }

    const indicatorMap = new Map(indicators.map((i) => [i.id, i]));
    const existingRecById = new Map(existingRecords.map((r) => [r.id, r]));
    const cleanActorName = actor.actorName.trim().slice(0, 120) || 'Guru PAI';
    const cleanClassName = classRoom.name.trim().slice(0, 40) || 'Kelas';
    const cleanStudentName = student.fullName.trim().slice(0, 150) || 'Peserta Didik';
    const cleanCardRef = cardReference.trim().slice(0, 80);
    const cleanSummary = summaryNotes.trim().slice(0, 500);
    const cleanReason =
      (changeReason || '').trim().slice(0, 250) ||
      (existingRep ? 'Pembaruan rekap kartu cetak' : 'Input rekap kartu cetak dari orang tua');

    const totalPlannedCells = indicators.length * 7;
    const counts = countDraftMatrixCodes(matrixValues, totalPlannedCells);
    const batch = writeBatch(db);
    let savedRecords = 0;

    for (const [cellKey, code] of Object.entries(matrixValues)) {
      if (!code) continue; // Strictly never save empty as BELUM
      const [indicatorId, date] = cellKey.split('|');
      const indicator = indicatorMap.get(indicatorId);
      if (!indicator || !date) continue;

      const recId = makeMutabaahRecordId(
        academicYearId,
        student.id,
        indicatorId,
        date,
        'KARTU_CETAK'
      );
      const recRef = doc(db, recordsCol(schoolId), recId);
      const prevRec = existingRecById.get(recId);

      // Skip no-op writes for quota efficiency
      if (
        prevRec &&
        !prevRec.isDeleted &&
        prevRec.achievementCode === code &&
        prevRec.location === 'rumah'
      ) {
        continue;
      }

      const logRef = doc(db, changeLogsCol(schoolId), `mcl-${generateClientTxId().slice(0, 16)}`);
      const noteText = cleanCardRef ? `Kartu cetak #${cleanCardRef}` : 'Rekap kartu cetak rumah';

      if (prevRec) {
        const nextRev = Math.min(100, (prevRec.revisionCount || 1) + 1);
        batch.update(recRef, {
          semester,
          classId: classRoom.id,
          className: cleanClassName,
          grade: classRoom.grade,
          phase: classRoom.phase,
          studentName: cleanStudentName,
          indicatorLabel: indicator.label.trim().slice(0, 120),
          indicatorCategory: indicator.category,
          location: 'rumah',
          achievementCode: code,
          notes: noteText.slice(0, 400),
          recordedByName: cleanActorName,
          revisionCount: nextRev,
          lastChangeReason: cleanReason,
          isDeleted: false,
          deletedAtIso: '',
          deletedBy: '',
          deletedByName: '',
          deleteReason: '',
          replacedByRecordId: '',
          updatedAt: serverTimestamp(),
          updatedBy: actor.actorUid,
        });
        batch.set(logRef, {
          schoolId,
          academicYearId,
          semester,
          recordId: recId,
          studentId: student.id,
          studentName: cleanStudentName,
          classId: classRoom.id,
          indicatorId,
          indicatorLabel: indicator.label.trim().slice(0, 120),
          date,
          action: prevRec.isDeleted ? 'restore' : 'edit',
          previousValue: formatMutabaahRecordSnapshot(prevRec),
          newValue: formatMutabaahRecordSnapshot({
            date,
            studentName: cleanStudentName,
            indicatorLabel: indicator.label,
            achievementCode: code,
            location: 'rumah',
            observationSource: 'KARTU_CETAK',
            notes: noteText,
            isDeleted: false,
          }),
          reason: cleanReason,
          actorUid: actor.actorUid,
          actorName: cleanActorName,
          actorRole: actor.actorRole,
          createdAt: serverTimestamp(),
        });
      } else {
        batch.set(recRef, {
          schoolId,
          academicYearId,
          semester,
          classId: classRoom.id,
          className: cleanClassName,
          grade: classRoom.grade,
          phase: classRoom.phase,
          studentId: student.id,
          studentName: cleanStudentName,
          date,
          indicatorId,
          indicatorLabel: indicator.label.trim().slice(0, 120),
          indicatorCategory: indicator.category,
          location: 'rumah',
          achievementCode: code,
          observationSource: 'KARTU_CETAK',
          notes: noteText.slice(0, 400),
          recordedByName: cleanActorName,
          revisionCount: 1,
          lastChangeReason: cleanReason,
          isDeleted: false,
          deletedAtIso: '',
          deletedBy: '',
          deletedByName: '',
          deleteReason: '',
          replacedByRecordId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actor.actorUid,
          updatedBy: actor.actorUid,
        });
        batch.set(logRef, {
          schoolId,
          academicYearId,
          semester,
          recordId: recId,
          studentId: student.id,
          studentName: cleanStudentName,
          classId: classRoom.id,
          indicatorId,
          indicatorLabel: indicator.label.trim().slice(0, 120),
          date,
          action: 'create',
          previousValue: '(Belum ada catatan)',
          newValue: formatMutabaahRecordSnapshot({
            date,
            studentName: cleanStudentName,
            indicatorLabel: indicator.label,
            achievementCode: code,
            location: 'rumah',
            observationSource: 'KARTU_CETAK',
            notes: noteText,
            isDeleted: false,
          }),
          reason: cleanReason,
          actorUid: actor.actorUid,
          actorName: cleanActorName,
          actorRole: actor.actorRole,
          createdAt: serverTimestamp(),
        });
      }
      savedRecords += 1;
    }

    const nowIso = new Date().toISOString();
    if (existingRep) {
      batch.update(reportRef, {
        semester,
        classId: classRoom.id,
        className: cleanClassName,
        grade: classRoom.grade,
        phase: classRoom.phase,
        studentName: cleanStudentName,
        status: targetStatus,
        receivedDate,
        cardReference: cleanCardRef,
        summaryNotes: cleanSummary,
        submittedAtIso: targetStatus === 'masuk' ? nowIso : existingRep.submittedAtIso,
        inputByUid: actor.actorUid,
        inputByName: cleanActorName,
        familyAccountId: (familyAccountId || existingRep.familyAccountId || '').slice(0, 128),
        familyCode: (familyCode || existingRep.familyCode || '').slice(0, 30),
        recordCount: counts.recordCount,
        mCount: counts.mCount,
        bCount: counts.bCount,
        belumCount: counts.belumCount,
        emptyCount: counts.emptyCount,
        revisionCount: Math.min(100, (existingRep.revisionCount || 1) + 1),
        lastChangeReason: cleanReason,
        updatedAt: serverTimestamp(),
        updatedBy: actor.actorUid,
      });
    } else {
      batch.set(reportRef, {
        schoolId,
        academicYearId,
        semester,
        classId: classRoom.id,
        className: cleanClassName,
        grade: classRoom.grade,
        phase: classRoom.phase,
        studentId: student.id,
        studentName: cleanStudentName,
        weekStart,
        weekEnd,
        channel: 'KARTU_CETAK',
        status: targetStatus,
        receivedDate,
        cardReference: cleanCardRef,
        summaryNotes: cleanSummary,
        clarificationNote: '',
        submittedAtIso: targetStatus === 'masuk' ? nowIso : '',
        inputByUid: actor.actorUid,
        inputByName: cleanActorName,
        verifiedByUid: '',
        verifiedByName: '',
        verifiedAtIso: '',
        isLocked: false,
        familyAccountId: (familyAccountId || '').slice(0, 128),
        familyCode: (familyCode || '').slice(0, 30),
        recordCount: counts.recordCount,
        mCount: counts.mCount,
        bCount: counts.bCount,
        belumCount: counts.belumCount,
        emptyCount: counts.emptyCount,
        revisionCount: 1,
        lastChangeReason: cleanReason,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actor.actorUid,
        updatedBy: actor.actorUid,
      });
    }

    await batch.commit();
    return { reportId, savedRecords };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.toLowerCase().includes('terkunci') ||
        error.message.toLowerCase().includes('duplikat'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function reviewMutabaahHomeReport(params: {
  schoolId: string;
  report: MutabaahHomeReport;
  decision: Extract<MutabaahHomeReportStatus, 'terverifikasi' | 'perlu_klarifikasi'>;
  clarificationNote: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const { schoolId, report, decision, clarificationNote, actor } = params;
  const docPath = `${homeReportsCol(schoolId)}/${report.id}`;
  const cleanNote = clarificationNote.trim().slice(0, 400);
  const cleanActorName = actor.actorName.trim().slice(0, 120) || 'Guru PAI';
  const nowIso = new Date().toISOString();

  if (decision === 'perlu_klarifikasi' && cleanNote.length < 3) {
    throw new Error('Tuliskan catatan klarifikasi minimal 3 karakter.');
  }

  try {
    await updateDoc(doc(db, homeReportsCol(schoolId), report.id), {
      status: decision,
      clarificationNote: decision === 'perlu_klarifikasi' ? cleanNote : report.clarificationNote,
      verifiedByUid: decision === 'terverifikasi' ? actor.actorUid : '',
      verifiedByName: decision === 'terverifikasi' ? cleanActorName : '',
      verifiedAtIso: decision === 'terverifikasi' ? nowIso : '',
      isLocked: decision === 'terverifikasi',
      revisionCount: Math.min(100, (report.revisionCount || 1) + 1),
      lastChangeReason:
        decision === 'terverifikasi'
          ? 'Diverifikasi dan dikunci oleh guru'
          : `Diminta klarifikasi: ${cleanNote}`.slice(0, 250),
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function reopenMutabaahHomeReport(params: {
  schoolId: string;
  report: MutabaahHomeReport;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const { schoolId, report, reason, actor } = params;
  const docPath = `${homeReportsCol(schoolId)}/${report.id}`;
  const cleanReason = reason.trim().slice(0, 250);
  if (cleanReason.length < 3) {
    throw new Error('Alasan pembukaan kembali wajib minimal 3 karakter.');
  }

  try {
    await updateDoc(doc(db, homeReportsCol(schoolId), report.id), {
      status: 'perlu_klarifikasi',
      clarificationNote: cleanReason,
      verifiedByUid: '',
      verifiedByName: '',
      verifiedAtIso: '',
      isLocked: false,
      revisionCount: Math.min(100, (report.revisionCount || 1) + 1),
      lastChangeReason: cleanReason,
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}
