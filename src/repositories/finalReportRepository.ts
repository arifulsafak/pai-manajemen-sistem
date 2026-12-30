import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId } from '../utils/syncLogic';
import { recordAuditLog } from './auditLogRepository';
import {
  COMPONENT_LABELS,
  formatWeightSummary,
  makeExemptionId,
  makeFinalReportId,
  makeWeightConfigId,
  sanitizeIdSegment,
  type FinalReportEngineRow,
  type WeightConfigValues,
} from '../utils/finalReportUtils';
import type {
  ExemptionStatus,
  FinalReportStatus,
  GradebookChangeLog,
  GradebookComponentKey,
  GradebookExemption,
  GradebookFinalReport,
  GradebookWeightConfig,
  SemesterType,
  UserRole,
} from '../types';

function weightConfigsCol(schoolId: string) {
  return `schools/${schoolId}/gradebookWeightConfigs`;
}

function exemptionsCol(schoolId: string) {
  return `schools/${schoolId}/gradebookExemptions`;
}

function finalReportsCol(schoolId: string) {
  return `schools/${schoolId}/gradebookFinalReports`;
}

function changeLogsCol(schoolId: string) {
  return `schools/${schoolId}/gradebookChangeLogs`;
}

function normalizeOptionalScore(val: number | null | undefined): number | null {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  return Math.max(0, Math.min(100, Math.round(val * 100) / 100));
}

function safeActorId(uid: string): string {
  return sanitizeIdSegment(uid).slice(0, 128);
}

function toTimestampMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    const fn = (val as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const sec = (val as { seconds?: number }).seconds;
    if (typeof sec === 'number') return sec * 1000;
  }
  return 0;
}

async function appendGradebookChangeLog(params: {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  entityType: GradebookChangeLog['entityType'];
  entityId: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  summary: string;
  previousValue: string;
  newValue: string;
  reason: string;
}): Promise<void> {
  const path = changeLogsCol(params.schoolId);
  const id = `gcl_${generateClientTxId().slice(0, 14)}`;
  const payload = {
    schoolId: params.schoolId,
    academicYearId: params.academicYearId,
    semester: params.semester,
    classId: params.classId || '',
    entityType: params.entityType,
    entityId: params.entityId.slice(0, 128),
    action: params.action.slice(0, 60),
    actorUid: params.actorUid,
    actorName: (params.actorName || 'Guru PAI').slice(0, 120),
    actorRole: params.actorRole,
    summary: params.summary.slice(0, 400),
    previousValue: params.previousValue.slice(0, 400),
    newValue: params.newValue.slice(0, 400),
    reason: params.reason.slice(0, 300),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, path, id), payload);
  } catch (error) {
    console.warn('Gagal mencatat riwayat perubahan gradebook:', error);
  }
}

export async function listGradebookWeightConfigs(
  schoolId: string,
  academicYearId: string
): Promise<GradebookWeightConfig[]> {
  const path = weightConfigsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<GradebookWeightConfig, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveGradebookWeightConfig(params: {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  values: WeightConfigValues;
  changeReason: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<GradebookWeightConfig> {
  const path = weightConfigsCol(params.schoolId);
  const id = makeWeightConfigId(params.academicYearId, params.semester, params.classId);
  const ref = doc(db, path, id);
  const trimmedReason = params.changeReason.trim().slice(0, 300);

  try {
    const existingSnap = await getDoc(ref);
    const exists = existingSnap.exists();
    const prevData = exists
      ? (existingSnap.data() as Omit<GradebookWeightConfig, 'id'>)
      : null;
    const nextVersion = prevData ? prevData.version + 1 : 1;

    const cleanValues = {
      presetLabel: params.values.presetLabel.trim().slice(0, 80),
      academicWeight: Math.round(params.values.academicWeight),
      attitudeWeight: Math.round(params.values.attitudeWeight),
      disciplineWeight: Math.round(params.values.disciplineWeight),
      tahfidzWeight: Math.round(params.values.tahfidzWeight),
      habituationWeight: Math.round(params.values.habituationWeight),
      tahfidzQualityShare: Math.round(params.values.tahfidzQualityShare),
      attitudeSpiritualShare: Math.round(params.values.attitudeSpiritualShare),
      normalizationPolicy: params.values.normalizationPolicy,
      roundingMode: params.values.roundingMode,
      kktpThreshold: Math.round(params.values.kktpThreshold),
      changeReason: trimmedReason,
      version: nextVersion,
    };

    if (exists) {
      await updateDoc(ref, {
        ...cleanValues,
        updatedAt: serverTimestamp(),
        updatedBy: params.actorUid,
      });
    } else {
      await setDoc(ref, {
        schoolId: params.schoolId,
        academicYearId: params.academicYearId,
        semester: params.semester,
        classId: params.classId || '',
        ...cleanValues,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: params.actorUid,
        updatedBy: params.actorUid,
      });
    }

    const newSummary = `${formatWeightSummary(params.values)} (${params.values.normalizationPolicy === 'renormalize_available' ? 'Normalisasi Proporsional' : 'Wajib Lengkap'})`;
    const prevSummary = prevData
      ? `${formatWeightSummary(prevData)} (${prevData.normalizationPolicy === 'renormalize_available' ? 'Normalisasi Proporsional' : 'Wajib Lengkap'})`
      : 'Preset Awal (70/10/5/10/5)';

    await appendGradebookChangeLog({
      schoolId: params.schoolId,
      academicYearId: params.academicYearId,
      semester: params.semester,
      classId: params.classId || '',
      entityType: 'weight_config',
      entityId: id,
      action: exists ? 'update_weights' : 'create_weights',
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      summary: `Konfigurasi bobot ${params.classId ? 'kelas' : 'default semester'} v${nextVersion}: ${cleanValues.presetLabel}`,
      previousValue: prevSummary,
      newValue: newSummary,
      reason: trimmedReason || 'Penyesuaian kebijakan bobot guru',
    });

    await recordAuditLog({
      schoolId: params.schoolId,
      academicYearId: params.academicYearId,
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: exists ? 'UPDATE_GRADEBOOK_WEIGHTS' : 'CREATE_GRADEBOOK_WEIGHTS',
      entityType: 'gradebookWeightConfigs',
      entityId: id,
      summary: `Menyimpan bobot rapor PAI v${nextVersion}: ${formatWeightSummary(params.values)}`,
    });

    return {
      id,
      schoolId: params.schoolId,
      academicYearId: params.academicYearId,
      semester: params.semester,
      classId: params.classId || '',
      ...cleanValues,
      createdBy: prevData?.createdBy || params.actorUid,
      updatedBy: params.actorUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${id}`);
  }
}

export async function listGradebookExemptions(
  schoolId: string,
  academicYearId: string
): Promise<GradebookExemption[]> {
  const path = exemptionsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<GradebookExemption, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveGradebookExemption(params: {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classId: string;
  studentId: string;
  studentName: string;
  component: GradebookComponentKey;
  reason: string;
  status: ExemptionStatus;
  isActive: boolean;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<GradebookExemption> {
  const path = exemptionsCol(params.schoolId);
  const id = makeExemptionId(
    params.academicYearId,
    params.semester,
    params.studentId,
    params.component
  );
  const ref = doc(db, path, id);
  const cleanReason = params.reason.trim().slice(0, 400);
  const nowIso = new Date().toISOString();

  const approvedBy =
    params.status === 'approved' ? safeActorId(params.actorUid) : '';
  const approvedByName =
    params.status === 'approved' ? (params.actorName || 'Guru PAI').slice(0, 120) : '';
  const approvedAtIso = params.status === 'approved' ? nowIso : '';

  try {
    const existingSnap = await getDoc(ref);
    const exists = existingSnap.exists();
    const prev = exists
      ? (existingSnap.data() as Omit<GradebookExemption, 'id'>)
      : null;

    if (exists) {
      await updateDoc(ref, {
        classId: params.classId,
        studentName: params.studentName.slice(0, 150),
        reason: cleanReason,
        status: params.status,
        approvedBy,
        approvedByName,
        approvedAtIso,
        isActive: params.isActive,
        updatedAt: serverTimestamp(),
        updatedBy: params.actorUid,
      });
    } else {
      await setDoc(ref, {
        schoolId: params.schoolId,
        academicYearId: params.academicYearId,
        semester: params.semester,
        classId: params.classId,
        studentId: params.studentId,
        studentName: params.studentName.slice(0, 150),
        component: params.component,
        reason: cleanReason,
        status: params.status,
        approvedBy,
        approvedByName,
        approvedAtIso,
        isActive: params.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: params.actorUid,
        updatedBy: params.actorUid,
      });
    }

    await appendGradebookChangeLog({
      schoolId: params.schoolId,
      academicYearId: params.academicYearId,
      semester: params.semester,
      classId: params.classId,
      entityType: 'exemption',
      entityId: id,
      action: exists ? 'update_exemption' : 'create_exemption',
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      summary: `Pengecualian ${COMPONENT_LABELS[params.component]} untuk ${params.studentName} (${params.status}, ${params.isActive ? 'aktif' : 'nonaktif'})`,
      previousValue: prev ? `${prev.status} (${prev.isActive ? 'aktif' : 'nonaktif'})` : 'Baru',
      newValue: `${params.status} (${params.isActive ? 'aktif' : 'nonaktif'})`,
      reason: cleanReason,
    });

    return {
      id,
      schoolId: params.schoolId,
      academicYearId: params.academicYearId,
      semester: params.semester,
      classId: params.classId,
      studentId: params.studentId,
      studentName: params.studentName,
      component: params.component,
      reason: cleanReason,
      status: params.status,
      approvedBy,
      approvedByName,
      approvedAtIso,
      isActive: params.isActive,
      createdBy: prev?.createdBy || params.actorUid,
      updatedBy: params.actorUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${id}`);
  }
}

export async function deleteGradebookExemption(params: {
  schoolId: string;
  exemption: GradebookExemption;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<void> {
  const path = exemptionsCol(params.schoolId);
  try {
    await deleteDoc(doc(db, path, params.exemption.id));
    await appendGradebookChangeLog({
      schoolId: params.schoolId,
      academicYearId: params.exemption.academicYearId,
      semester: params.exemption.semester,
      classId: params.exemption.classId,
      entityType: 'exemption',
      entityId: params.exemption.id,
      action: 'delete_exemption',
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      summary: `Menghapus pengecualian ${COMPONENT_LABELS[params.exemption.component]} untuk ${params.exemption.studentName}`,
      previousValue: `${params.exemption.status} (${params.exemption.reason.slice(0, 80)})`,
      newValue: 'Dihapus',
      reason: 'Pengecualian dibatalkan oleh guru',
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${path}/${params.exemption.id}`
    );
  }
}

export async function listGradebookFinalReports(
  schoolId: string,
  academicYearId: string
): Promise<GradebookFinalReport[]> {
  const path = finalReportsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<GradebookFinalReport, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFinalReportDraftOrApproval(params: {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  row: FinalReportEngineRow;
  configVersion: number;
  weightSummary: string;
  descriptionText: string;
  teacherNote: string;
  targetStatus: 'draft' | 'approved';
  reason: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<GradebookFinalReport> {
  const { row } = params;
  const path = finalReportsCol(params.schoolId);
  const id = makeFinalReportId(
    params.academicYearId,
    params.semester,
    row.student.id
  );
  const ref = doc(db, path, id);
  const nowIso = new Date().toISOString();

  try {
    const existingSnap = await getDoc(ref);
    const exists = existingSnap.exists();
    const prev = exists
      ? (existingSnap.data() as Omit<GradebookFinalReport, 'id'>)
      : null;

    if (prev && prev.status === 'finalized') {
      throw new Error(
        'Nilai rapor ini sudah berstatus Final & terkunci. Admin utama perlu membuka kembali terlebih dahulu untuk revisi.'
      );
    }

    const nextRevision = prev ? prev.revisionNumber + 1 : 1;
    const isApproved = params.targetStatus === 'approved';
    const cleanDesc = params.descriptionText.trim().slice(0, 2000);
    const cleanNote = params.teacherNote.trim().slice(0, 400);

    const commonFields = {
      classId: row.student.currentClassId,
      className: row.className.slice(0, 40),
      grade: Math.max(1, Math.min(6, Math.round(row.student.currentGrade))),
      studentName: row.student.fullName.slice(0, 150),
      nis: (row.student.nis || '').slice(0, 40),
      nisn: (row.student.nisn || '').slice(0, 40),
      configVersion: Math.max(1, Math.round(params.configVersion)),
      weightSummary: params.weightSummary.slice(0, 160),
      effectiveWeightsSummary: row.calc.effectiveWeightsSummary.slice(0, 200),
      academicScore: normalizeOptionalScore(row.components.academic.score),
      attitudeScore: normalizeOptionalScore(row.components.attitude.score),
      disciplineScore: normalizeOptionalScore(row.components.discipline.score),
      tahfidzScore: normalizeOptionalScore(row.components.tahfidz.score),
      habituationScore: normalizeOptionalScore(row.components.habituation.score),
      finalScoreRaw: normalizeOptionalScore(row.calc.finalScoreRaw),
      finalScore: normalizeOptionalScore(row.calc.finalScore),
      predicateCode: row.calc.predicateCode,
      predicateLabel: row.calc.predicateLabel.slice(0, 40),
      exemptComponents: row.calc.exemptComponents.slice(0, 5),
      missingComponents: row.calc.missingComponents.slice(0, 5),
      descriptionDraft: row.suggestedDescription.slice(0, 2000),
      descriptionApproved: isApproved ? cleanDesc : prev?.descriptionApproved || cleanDesc,
      teacherNote: cleanNote,
      status: params.targetStatus as FinalReportStatus,
      teacherApprovedBy: isApproved ? safeActorId(params.actorUid) : '',
      teacherApprovedByName: isApproved
        ? (params.actorName || 'Guru PAI').slice(0, 120)
        : '',
      teacherApprovedAtIso: isApproved ? nowIso : '',
      finalizedBy: '',
      finalizedByName: '',
      finalizedAtIso: '',
      revisionNumber: nextRevision,
    };

    if (exists) {
      await updateDoc(ref, {
        ...commonFields,
        updatedAt: serverTimestamp(),
        updatedBy: params.actorUid,
      });
    } else {
      await setDoc(ref, {
        schoolId: params.schoolId,
        academicYearId: params.academicYearId,
        semester: params.semester,
        studentId: row.student.id,
        ...commonFields,
        reopenReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: params.actorUid,
        updatedBy: params.actorUid,
      });
    }

    await appendGradebookChangeLog({
      schoolId: params.schoolId,
      academicYearId: params.academicYearId,
      semester: params.semester,
      classId: row.student.currentClassId,
      entityType: 'final_report',
      entityId: id,
      action: isApproved ? 'approve_report' : 'save_draft',
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      summary: isApproved
        ? `Guru menyetujui nilai akhir & deskripsi ${row.student.fullName}: ${commonFields.finalScore ?? 'BTD'} (${commonFields.predicateCode})`
        : `Menyimpan draf nilai akhir ${row.student.fullName}: ${commonFields.finalScore ?? 'BTD'}`,
      previousValue: prev
        ? `Status ${prev.status}, nilai ${prev.finalScore ?? 'BTD'}, rev ${prev.revisionNumber}`
        : 'Belum tersimpan',
      newValue: `Status ${params.targetStatus}, nilai ${commonFields.finalScore ?? 'BTD'}, rev ${nextRevision}`,
      reason: params.reason.trim() || (isApproved ? 'Verifikasi & persetujuan guru' : 'Simpan draf pengolahan'),
    });

    return {
      id,
      schoolId: params.schoolId,
      academicYearId: params.academicYearId,
      semester: params.semester,
      studentId: row.student.id,
      ...commonFields,
      reopenReason: prev?.reopenReason || '',
      createdBy: prev?.createdBy || params.actorUid,
      updatedBy: params.actorUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${id}`);
  }
}

export async function finalizeStudentReport(params: {
  schoolId: string;
  report: GradebookFinalReport;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<GradebookFinalReport> {
  const { report } = params;
  if (report.status === 'finalized') {
    return report;
  }
  if (report.status !== 'approved' || !report.teacherApprovedBy) {
    throw new Error(
      'Nilai akhir dan deskripsi wajib disetujui guru terlebih dahulu sebelum finalisasi.'
    );
  }
  if (report.finalScore === null || report.descriptionApproved.trim().length < 10) {
    throw new Error(
      'Nilai akhir valid dan deskripsi yang telah disetujui wajib tersedia sebelum finalisasi.'
    );
  }

  const path = finalReportsCol(params.schoolId);
  const ref = doc(db, path, report.id);
  const nowIso = new Date().toISOString();
  const nextRevision = report.revisionNumber + 1;

  try {
    await updateDoc(ref, {
      status: 'finalized',
      finalizedBy: safeActorId(params.actorUid),
      finalizedByName: (params.actorName || 'Guru PAI').slice(0, 120),
      finalizedAtIso: nowIso,
      revisionNumber: nextRevision,
      updatedAt: serverTimestamp(),
      updatedBy: params.actorUid,
    });

    await appendGradebookChangeLog({
      schoolId: params.schoolId,
      academicYearId: report.academicYearId,
      semester: report.semester,
      classId: report.classId,
      entityType: 'final_report',
      entityId: report.id,
      action: 'finalize_report',
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      summary: `Finalisasi & kunci rapor ${report.studentName}: ${report.finalScore} (${report.predicateCode})`,
      previousValue: `approved (rev ${report.revisionNumber})`,
      newValue: `finalized (rev ${nextRevision})`,
      reason: 'Finalisasi rapor PAI semester berjalan',
    });

    await recordAuditLog({
      schoolId: params.schoolId,
      academicYearId: report.academicYearId,
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: 'FINALIZE_GRADEBOOK_REPORT',
      entityType: 'gradebookFinalReports',
      entityId: report.id,
      summary: `Mengunci nilai akhir rapor PAI ${report.studentName} (${report.finalScore})`,
    });

    return {
      ...report,
      status: 'finalized',
      finalizedBy: safeActorId(params.actorUid),
      finalizedByName: params.actorName || 'Guru PAI',
      finalizedAtIso: nowIso,
      revisionNumber: nextRevision,
      updatedBy: params.actorUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${path}/${report.id}`);
  }
}

export async function reopenFinalReport(params: {
  schoolId: string;
  report: GradebookFinalReport;
  reopenReason: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}): Promise<GradebookFinalReport> {
  const { report } = params;
  const cleanReason = params.reopenReason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Alasan pembukaan kembali wajib minimal 3 karakter.');
  }

  const path = finalReportsCol(params.schoolId);
  const ref = doc(db, path, report.id);
  const nextRevision = report.revisionNumber + 1;

  try {
    await updateDoc(ref, {
      status: 'draft',
      reopenReason: cleanReason,
      finalizedBy: '',
      finalizedByName: '',
      finalizedAtIso: '',
      revisionNumber: nextRevision,
      updatedAt: serverTimestamp(),
      updatedBy: params.actorUid,
    });

    await appendGradebookChangeLog({
      schoolId: params.schoolId,
      academicYearId: report.academicYearId,
      semester: report.semester,
      classId: report.classId,
      entityType: 'final_report',
      entityId: report.id,
      action: 'reopen_report',
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      summary: `Admin membuka kembali rapor final ${report.studentName} untuk revisi`,
      previousValue: `finalized (rev ${report.revisionNumber})`,
      newValue: `draft (rev ${nextRevision})`,
      reason: cleanReason,
    });

    return {
      ...report,
      status: 'draft',
      reopenReason: cleanReason,
      finalizedBy: '',
      finalizedByName: '',
      finalizedAtIso: '',
      revisionNumber: nextRevision,
      updatedBy: params.actorUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${path}/${report.id}`);
  }
}

export async function listGradebookChangeLogs(
  schoolId: string,
  academicYearId: string
): Promise<GradebookChangeLog[]> {
  const path = changeLogsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GradebookChangeLog, 'id'>),
      }))
      .sort((a, b) => toTimestampMillis(b.createdAt) - toTimestampMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
