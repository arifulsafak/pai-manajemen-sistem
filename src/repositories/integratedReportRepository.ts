import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId, toMillis } from '../utils/syncLogic';
import {
  buildPublishMetadataPatch,
  makeIntegratedReportId,
  validateApprovedSnapshotForPublish,
  validateReportStatusTransition,
} from '../utils/integratedReportUtils';
import type {
  AcademicSnapshot,
  MutabaahReportSnapshot,
  TahfidzReportSnapshot,
} from '../utils/integratedReportUtils';
import type {
  ClassRoom,
  IntegratedReport,
  IntegratedReportStatus,
  PersistedIntegratedReportStatus,
  ReportApproval,
  ReportApprovalAction,
  ReportVersion,
  SemesterType,
  Student,
  UserRole,
} from '../types';

function reportsCol(schoolId: string) {
  return `schools/${schoolId}/reports`;
}
function versionsCol(schoolId: string) {
  return `schools/${schoolId}/reportVersions`;
}
function approvalsCol(schoolId: string) {
  return `schools/${schoolId}/reportApprovals`;
}

export interface ReportActor {
  uid: string;
  name: string;
  role: UserRole;
}

export async function listIntegratedReports(
  schoolId: string,
  academicYearId: string,
  semester?: SemesterType
): Promise<IntegratedReport[]> {
  const path = reportsCol(schoolId);
  try {
    const constraints = [
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
    ];
    if (semester) constraints.push(where('semester', '==', semester));
    const snap = await getDocs(query(collection(db, path), ...constraints, limit(500)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<IntegratedReport, 'id'>) }))
      .sort((a, b) => a.studentName.localeCompare(b.studentName, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listReportHistory(
  schoolId: string,
  reportId: string
): Promise<{ versions: ReportVersion[]; approvals: ReportApproval[] }> {
  try {
    const [vSnap, aSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, versionsCol(schoolId)),
          where('schoolId', '==', schoolId),
          where('reportId', '==', reportId),
          limit(50)
        )
      ),
      getDocs(
        query(
          collection(db, approvalsCol(schoolId)),
          where('schoolId', '==', schoolId),
          where('reportId', '==', reportId),
          limit(100)
        )
      ),
    ]);
    const versions = vSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ReportVersion, 'id'>) }))
      .sort((a, b) => b.versionNumber - a.versionNumber);
    const approvals = aSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ReportApproval, 'id'>) }))
      .sort((a, b) => (toMillis(b.createdAt) || 0) - (toMillis(a.createdAt) || 0));
    return { versions, approvals };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, versionsCol(schoolId));
  }
}

export interface SaveIntegratedReportParams {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classRoom: ClassRoom;
  student: Student;
  existing?: IntegratedReport | null;
  publishedFamilyId: string;
  academic: AcademicSnapshot;
  mutabaah: MutabaahReportSnapshot;
  tahfidz?: TahfidzReportSnapshot;
  academicDescriptionFinal: string;
  academicFollowUp: string;
  mutabaahDescriptionFinal: string;
  mutabaahStrengtheningAreas: string;
  mutabaahCoachingRecommendation: string;
  tahfidzNotesFinal?: string;
  tahfidzRecommendation?: string;
  targetStatus: PersistedIntegratedReportStatus;
  action: ReportApprovalAction;
  reason: string;
  actor: ReportActor;
}

export async function saveIntegratedReportWithAudit(
  params: SaveIntegratedReportParams
): Promise<{ reportId: string; versionNumber: number }> {
  const {
    schoolId,
    academicYearId,
    semester,
    classRoom,
    student,
    existing,
    publishedFamilyId,
    academic,
    mutabaah,
    tahfidz,
    academicDescriptionFinal,
    academicFollowUp,
    mutabaahDescriptionFinal,
    mutabaahStrengtheningAreas,
    mutabaahCoachingRecommendation,
    tahfidzNotesFinal,
    tahfidzRecommendation,
    targetStatus,
    action,
    reason,
    actor,
  } = params;

  const fromStatus: IntegratedReportStatus = existing?.status || 'belum_dibuat';
  const guard = validateReportStatusTransition({
    from: fromStatus,
    to: targetStatus,
    reason,
    academicDescriptionFinal,
    mutabaahDescriptionFinal,
  });
  if (!guard.allowed) {
    throw new Error(guard.error || 'Transisi status rapor tidak diizinkan.');
  }

  // Stage 5.1: NEVER recompute or overwrite snapshot fields when publishing an approved report.
  if (fromStatus === 'disetujui' && targetStatus === 'diterbitkan') {
    return publishApprovedIntegratedReport({
      schoolId,
      report: existing,
      reason,
      actor,
    });
  }

  const reportId = existing?.id || makeIntegratedReportId(academicYearId, semester, student.id);
  const cleanActorName = (actor.name || 'Guru PAI').trim().slice(0, 120);
  const cleanReason = reason.trim().slice(0, 300);
  const nowIso = new Date().toISOString();
  const nextVersion = existing
    ? existing.status === 'diterbitkan' && targetStatus === 'direvisi'
      ? Math.min(200, existing.versionNumber + 1)
      : targetStatus === 'disetujui' || targetStatus === 'diterbitkan'
      ? Math.min(200, existing.versionNumber)
      : existing.versionNumber
    : 1;

  const cleanAcadDesc = academicDescriptionFinal.trim().slice(0, 2000);
  const cleanAcadFollowUp = academicFollowUp.trim().slice(0, 1000);
  const cleanMutDesc = mutabaahDescriptionFinal.trim().slice(0, 2000);
  const cleanMutStrength = mutabaahStrengtheningAreas.trim().slice(0, 800);
  const cleanMutCoach = mutabaahCoachingRecommendation.trim().slice(0, 1000);
  const cleanTahfidzNotes = (tahfidzNotesFinal ?? tahfidz?.suggestedNotes ?? '').trim().slice(0, 1500);
  const cleanTahfidzRec = (tahfidzRecommendation ?? tahfidz?.suggestedRecommendation ?? '').trim().slice(0, 1000);

  const reportRef = doc(db, reportsCol(schoolId), reportId);
  const versionId = `rv-${generateClientTxId().slice(0, 16)}`;
  const approvalId = `ra-${generateClientTxId().slice(0, 16)}`;
  const versionRef = doc(db, versionsCol(schoolId), versionId);
  const approvalRef = doc(db, approvalsCol(schoolId), approvalId);

  const isApproving = targetStatus === 'disetujui';
  const isPublishing = targetStatus === 'diterbitkan';
  const isRevokingApproval = fromStatus === 'disetujui' && (targetStatus === 'direvisi' || targetStatus === 'draf');

  const payload = {
    schoolId,
    academicYearId,
    semester,
    classId: classRoom.id,
    className: classRoom.name.trim().slice(0, 40),
    grade: classRoom.grade,
    phase: classRoom.phase,
    studentId: student.id,
    studentName: student.fullName.trim().slice(0, 150),
    nis: (student.nis || '').trim().slice(0, 40),
    nisn: (student.nisn || '').trim().slice(0, 40),
    status: targetStatus,
    versionNumber: nextVersion,
    publishedFamilyId: (publishedFamilyId || '').trim().slice(0, 128),
    academicSource: academic.academicSource,
    academicFinalScore: academic.academicFinalScore,
    academicPredicateCode: academic.academicPredicateCode,
    academicPredicateLabel: academic.academicPredicateLabel.slice(0, 40),
    academicKktpThreshold: Math.round(academic.academicKktpThreshold),
    academicMasteredTps: academic.academicMasteredTps.slice(0, 20),
    academicStrengtheningTps: academic.academicStrengtheningTps.slice(0, 20),
    academicEvidenceSummary: academic.academicEvidenceSummary.slice(0, 500),
    academicDescriptionDraft: academic.suggestedDescription.slice(0, 2000),
    academicDescriptionFinal: cleanAcadDesc,
    academicFollowUp: cleanAcadFollowUp,
    mutabaahDataSufficient: mutabaah.mutabaahDataSufficient,
    mutabaahDataWarning: mutabaah.mutabaahDataWarning.slice(0, 400),
    mutabaahSklCategory: mutabaah.mutabaahSklCategory,
    mutabaahSklLabel: mutabaah.mutabaahSklLabel.slice(0, 50),
    mutabaahHomeCount: mutabaah.mutabaahHomeCount,
    mutabaahSchoolCount: mutabaah.mutabaahSchoolCount,
    mutabaahReflectionCount: mutabaah.mutabaahReflectionCount,
    mutabaahVerifiedReportCount: mutabaah.mutabaahVerifiedReportCount,
    mutabaahPortfolioCount: mutabaah.mutabaahPortfolioCount,
    mutabaahAspectsSummary: mutabaah.mutabaahAspectsSummary.slice(0, 800),
    mutabaahHomeInfoText: mutabaah.mutabaahHomeInfoText.slice(0, 1000),
    mutabaahSchoolObsText: mutabaah.mutabaahSchoolObsText.slice(0, 1000),
    mutabaahReflectionText: mutabaah.mutabaahReflectionText.slice(0, 1000),
    mutabaahDescriptionDraft: mutabaah.suggestedDescription.slice(0, 2000),
    mutabaahDescriptionFinal: cleanMutDesc,
    mutabaahStrengtheningAreas: cleanMutStrength,
    mutabaahCoachingRecommendation: cleanMutCoach,
    ...(tahfidz
      ? {
          tahfidzDataAvailable: tahfidz.tahfidzDataAvailable,
          tahfidzVerifiedVerseCount: tahfidz.tahfidzVerifiedVerseCount,
          tahfidzCompletedSurahCount: tahfidz.tahfidzCompletedSurahCount,
          tahfidzCompletedSurahLabels: tahfidz.tahfidzCompletedSurahLabels.slice(0, 114),
          tahfidzNewSetoranCount: tahfidz.tahfidzNewSetoranCount,
          tahfidzMurajaahCount: tahfidz.tahfidzMurajaahCount,
          tahfidzRepeatCount: tahfidz.tahfidzRepeatCount,
          tahfidzTargetVerseCount: tahfidz.tahfidzTargetVerseCount,
          tahfidzTargetCoveredCount: tahfidz.tahfidzTargetCoveredCount,
          tahfidzAverageScore: tahfidz.tahfidzAverageScore,
          tahfidzQualitySummary: tahfidz.tahfidzQualitySummary.slice(0, 600),
          tahfidzNotesDraft: tahfidz.suggestedNotes.slice(0, 1500),
          tahfidzNotesFinal: cleanTahfidzNotes,
          tahfidzRecommendation: cleanTahfidzRec,
        }
      : {}),
    createdByName: existing?.createdByName || cleanActorName,
    approvedBy: isApproving
      ? actor.uid
      : isRevokingApproval || targetStatus === 'direvisi'
      ? ''
      : existing?.approvedBy || '',
    approvedByName: isApproving
      ? cleanActorName
      : isRevokingApproval || targetStatus === 'direvisi'
      ? ''
      : existing?.approvedByName || '',
    approvedAtIso: isApproving
      ? nowIso
      : isRevokingApproval || targetStatus === 'direvisi'
      ? ''
      : existing?.approvedAtIso || '',
    publishedBy: isPublishing ? actor.uid : existing?.publishedBy || '',
    publishedByName: isPublishing ? cleanActorName : existing?.publishedByName || '',
    publishedAtIso: isPublishing ? nowIso : existing?.publishedAtIso || '',
    lastChangeReason: cleanReason,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  };

  try {
    const batch = writeBatch(db);
    if (existing) {
      batch.update(reportRef, payload);
    } else {
      batch.set(reportRef, {
        ...payload,
        createdAt: serverTimestamp(),
        createdBy: actor.uid,
      });
    }

    batch.set(versionRef, {
      schoolId,
      academicYearId,
      semester,
      classId: classRoom.id,
      studentId: student.id,
      studentName: student.fullName.trim().slice(0, 150),
      reportId,
      versionNumber: nextVersion,
      statusAtVersion: targetStatus,
      academicFinalScore: academic.academicFinalScore,
      academicDescriptionFinal: cleanAcadDesc,
      academicFollowUp: cleanAcadFollowUp,
      mutabaahSklCategory: mutabaah.mutabaahSklCategory,
      mutabaahDescriptionFinal: cleanMutDesc,
      mutabaahStrengtheningAreas: cleanMutStrength,
      mutabaahCoachingRecommendation: cleanMutCoach,
      ...(tahfidz
        ? {
            tahfidzVerifiedVerseCount: tahfidz.tahfidzVerifiedVerseCount,
            tahfidzCompletedSurahCount: tahfidz.tahfidzCompletedSurahCount,
            tahfidzNotesFinal: cleanTahfidzNotes,
            tahfidzRecommendation: cleanTahfidzRec,
          }
        : {}),
      changeReason: cleanReason || `Pembaruan status ke ${targetStatus}`,
      actorUid: actor.uid,
      actorName: cleanActorName,
      createdAt: serverTimestamp(),
    });

    batch.set(approvalRef, {
      schoolId,
      academicYearId,
      semester,
      classId: classRoom.id,
      studentId: student.id,
      studentName: student.fullName.trim().slice(0, 150),
      reportId,
      versionNumber: nextVersion,
      action,
      fromStatus,
      toStatus: targetStatus,
      reason: cleanReason || `Status diubah ke ${targetStatus}`,
      actorUid: actor.uid,
      actorName: cleanActorName,
      actorRole: actor.role,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { reportId, versionNumber: nextVersion };
  } catch (error) {
    handleFirestoreError(
      error,
      existing ? OperationType.UPDATE : OperationType.CREATE,
      `${reportsCol(schoolId)}/${reportId}`
    );
  }
}

/**
 * Stage 5.1: Publishes an already-approved integrated report without recomputing or
 * overwriting ANY Academic, Mutaba'ah, or Tahfidz snapshot fields.
 * Only allowed metadata keys (status, publishedBy, publishedByName, publishedAtIso,
 * lastChangeReason, updatedAt, updatedBy) are updated on `/reports/{reportId}`.
 */
export async function publishApprovedIntegratedReport(params: {
  schoolId: string;
  report: IntegratedReport | null | undefined;
  reason: string;
  actor: ReportActor;
}): Promise<{ reportId: string; versionNumber: number }> {
  const { schoolId, report, reason, actor } = params;
  const check = validateApprovedSnapshotForPublish(report);
  if (!check.valid || !report) {
    throw new Error(
      check.error || 'Snapshot rapor yang disetujui tidak valid sehingga penerbitan dibatalkan.'
    );
  }

  const cleanActorName = (actor.name || 'Guru PAI').trim().slice(0, 120);
  const cleanReason = (reason || 'Menerbitkan rapor yang telah disetujui').trim().slice(0, 300);
  const nowIso = new Date().toISOString();
  const hasTahfidzSnapshot = typeof report.tahfidzDataAvailable === 'boolean';

  const reportRef = doc(db, reportsCol(schoolId), report.id);
  const versionRef = doc(db, versionsCol(schoolId), `rv-${generateClientTxId().slice(0, 16)}`);
  const approvalRef = doc(db, approvalsCol(schoolId), `ra-${generateClientTxId().slice(0, 16)}`);

  const metadataPatch = buildPublishMetadataPatch({
    publishedBy: actor.uid,
    publishedByName: cleanActorName,
    publishedAtIso: nowIso,
    lastChangeReason: cleanReason,
    updatedBy: actor.uid,
  });

  try {
    const batch = writeBatch(db);
    batch.update(reportRef, {
      ...metadataPatch,
      updatedAt: serverTimestamp(),
    });

    // Copy snapshot values strictly from the already-approved report document
    batch.set(versionRef, {
      schoolId,
      academicYearId: report.academicYearId,
      semester: report.semester,
      classId: report.classId,
      studentId: report.studentId,
      studentName: report.studentName,
      reportId: report.id,
      versionNumber: report.versionNumber,
      statusAtVersion: 'diterbitkan',
      academicFinalScore: report.academicFinalScore,
      academicDescriptionFinal: report.academicDescriptionFinal,
      academicFollowUp: report.academicFollowUp,
      mutabaahSklCategory: report.mutabaahSklCategory,
      mutabaahDescriptionFinal: report.mutabaahDescriptionFinal,
      mutabaahStrengtheningAreas: report.mutabaahStrengtheningAreas,
      mutabaahCoachingRecommendation: report.mutabaahCoachingRecommendation,
      ...(hasTahfidzSnapshot
        ? {
            tahfidzVerifiedVerseCount: report.tahfidzVerifiedVerseCount ?? 0,
            tahfidzCompletedSurahCount: report.tahfidzCompletedSurahCount ?? 0,
            tahfidzNotesFinal: report.tahfidzNotesFinal ?? '',
            tahfidzRecommendation: report.tahfidzRecommendation ?? '',
          }
        : {}),
      changeReason: cleanReason,
      actorUid: actor.uid,
      actorName: cleanActorName,
      createdAt: serverTimestamp(),
    });

    batch.set(approvalRef, {
      schoolId,
      academicYearId: report.academicYearId,
      semester: report.semester,
      classId: report.classId,
      studentId: report.studentId,
      studentName: report.studentName,
      reportId: report.id,
      versionNumber: report.versionNumber,
      action: 'terbitkan',
      fromStatus: 'disetujui',
      toStatus: 'diterbitkan',
      reason: cleanReason,
      actorUid: actor.uid,
      actorName: cleanActorName,
      actorRole: actor.role,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { reportId: report.id, versionNumber: report.versionNumber };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${reportsCol(schoolId)}/${report.id}`);
  }
}

export async function syncPublishedReportFamilyLink(params: {
  schoolId: string;
  report: IntegratedReport;
  publishedFamilyId: string;
  actor: ReportActor;
}): Promise<void> {
  const { schoolId, report, publishedFamilyId, actor } = params;
  const cleanFam = publishedFamilyId.trim().slice(0, 128);
  const reportRef = doc(db, reportsCol(schoolId), report.id);
  const approvalRef = doc(db, approvalsCol(schoolId), `ra-${generateClientTxId().slice(0, 16)}`);
  const reason = cleanFam
    ? 'Menautkan akses baca rapor terbit ke akun keluarga aktif'
    : 'Melepaskan tautan akses baca akun keluarga pada rapor';

  try {
    const batch = writeBatch(db);
    batch.update(reportRef, {
      publishedFamilyId: cleanFam,
      lastChangeReason: reason,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    });
    batch.set(approvalRef, {
      schoolId,
      academicYearId: report.academicYearId,
      semester: report.semester,
      classId: report.classId,
      studentId: report.studentId,
      studentName: report.studentName,
      reportId: report.id,
      versionNumber: report.versionNumber,
      action: 'sinkron_keluarga',
      fromStatus: report.status,
      toStatus: report.status,
      reason,
      actorUid: actor.uid,
      actorName: (actor.name || 'Guru PAI').trim().slice(0, 120),
      actorRole: actor.role,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${reportsCol(schoolId)}/${report.id}`);
  }
}
