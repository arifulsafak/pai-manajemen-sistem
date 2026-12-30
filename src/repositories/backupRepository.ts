import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { BACKUP_COLLECTION_KEYS, buildBackupPayload } from '../utils/adminReportUtils';
import type { BackupCollectionKey, BackupPayload } from '../types';

const BACKUP_QUERY_LIMITS: Record<BackupCollectionKey, number> = {
  academicYears: 100,
  adminTasks: 500,
  classes: 100,
  students: 500,
  enrollments: 1000,
  curriculumItems: 300,
  learningObjectives: 500,
  materials: 500,
  learningPlans: 500,
  academicEvents: 300,
  teachingSchedules: 300,
  lessonModules: 300,
  teachingJournals: 500,
  attendanceSessions: 600,
  questionBank: 500,
  assessments: 500,
  scores: 1000,
  tahfidzTargets: 500,
  tahfidzRecords: 1000,
  documentArchives: 500,
  attitudeIndicators: 200,
  attitudeObservations: 1000,
  attitudeAssessments: 200,
  attitudeDescriptions: 600,
  gradeImportBatches: 200,
  gradeImportErrors: 1000,
  disciplineRecords: 600,
  habituationRecords: 1000,
};

export async function exportSchoolBackup(params: {
  schoolId: string;
  schoolName: string;
  exportedBy: string;
}): Promise<BackupPayload> {
  const collections: Partial<Record<BackupCollectionKey, Record<string, unknown>[]>> = {};

  for (const key of BACKUP_COLLECTION_KEYS) {
    const path = `schools/${params.schoolId}/${key}`;
    try {
      const q = query(
        collection(db, path),
        where('schoolId', '==', params.schoolId),
        limit(BACKUP_QUERY_LIMITS[key])
      );
      const snap = await getDocs(q);
      collections[key] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Record<string, unknown>),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  return buildBackupPayload({
    schoolId: params.schoolId,
    schoolName: params.schoolName,
    exportedBy: params.exportedBy,
    collections,
  });
}

function deserializeValue(val: unknown): unknown {
  if (val == null) return val;
  if (Array.isArray(val)) return val.map((item) => deserializeValue(item));
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (obj.__type === 'timestamp' && typeof obj.iso === 'string') {
      const d = new Date(obj.iso);
      if (!Number.isNaN(d.getTime())) {
        return Timestamp.fromDate(d);
      }
      return serverTimestamp();
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = deserializeValue(v);
    }
    return out;
  }
  return val;
}

export interface RestoreResult {
  restored: number;
  skippedExisting: number;
  failed: number;
  failedDetails: string[];
}

/**
 * Restores a validated BackupPayload into Firestore safely using non-destructive
 * create-if-missing (skip existing IDs by default) so existing academic history is never overwritten silently.
 */
export async function restoreSchoolBackup(params: {
  schoolId: string;
  actorUid: string;
  payload: BackupPayload;
  onProgress?: (label: string, current: number, total: number) => void;
}): Promise<RestoreResult> {
  const result: RestoreResult = {
    restored: 0,
    skippedExisting: 0,
    failed: 0,
    failedDetails: [],
  };

  let processed = 0;
  const total = params.payload.totalRecords;

  for (const key of BACKUP_COLLECTION_KEYS) {
    const rows = params.payload.collections[key] || [];
    for (const rawRow of rows) {
      processed += 1;
      const docId = String(rawRow.id || '');
      if (!docId) continue;

      params.onProgress?.(`Memulihkan ${key}...`, processed, total);

      const ref = doc(db, `schools/${params.schoolId}/${key}`, docId);
      try {
        const existing = await getDoc(ref);
        if (existing.exists()) {
          result.skippedExisting += 1;
          continue;
        }

        const clean: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawRow)) {
          if (k === 'id') continue;
          if (k === 'createdAt' || k === 'updatedAt' || k === 'createdBy' || k === 'updatedBy') {
            continue;
          }
          clean[k] = deserializeValue(v);
        }

        clean.schoolId = params.schoolId;
        clean.createdBy = params.actorUid;
        clean.updatedBy = params.actorUid;
        clean.createdAt = serverTimestamp();
        clean.updatedAt = serverTimestamp();

        await setDoc(ref, clean);
        result.restored += 1;
      } catch (err) {
        result.failed += 1;
        if (result.failedDetails.length < 10) {
          const msg = err instanceof Error ? err.message : 'Ditolak oleh aturan keamanan';
          result.failedDetails.push(`${key}/${docId}: ${msg}`);
        }
      }
    }
  }

  return result;
}
