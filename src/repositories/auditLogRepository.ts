import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId } from '../utils/syncLogic';
import type { AuditLog, UserRole } from '../types';

function colPath(schoolId: string) {
  return `schools/${schoolId}/auditLogs`;
}

export async function recordAuditLog(params: {
  schoolId: string;
  academicYearId?: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}): Promise<void> {
  const path = colPath(params.schoolId);
  const id = `log-${generateClientTxId().slice(0, 12)}`;
  const payload: Record<string, unknown> = {
    schoolId: params.schoolId,
    actorUid: params.actorUid,
    actorName: params.actorName.slice(0, 120),
    actorRole: params.actorRole,
    action: params.action.slice(0, 80),
    entityType: params.entityType.slice(0, 60),
    entityId: params.entityId.slice(0, 128),
    summary: params.summary.slice(0, 300),
    createdAt: serverTimestamp(),
  };
  if (params.academicYearId) {
    payload.academicYearId = params.academicYearId;
  }

  try {
    await setDoc(doc(db, path, id), payload);
  } catch (error) {
    // Non-fatal in case offline write queue handles primary mutation
    console.warn('Gagal mencatat audit log:', error);
  }
}

export async function listAuditLogs(
  schoolId: string,
  maxItems = 25
): Promise<AuditLog[]> {
  const path = colPath(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AuditLog, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
