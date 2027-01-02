import {
  collection,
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
import { toMillis } from '../utils/syncLogic';
import { normalizeGoogleEmail } from '../utils/mutabaahFamilyUtils';
import { makeMutabaahRecordId } from '../utils/mutabaahUtils';
import {
  countDraftMatrixCodes,
  makeMutabaahHomeReportId,
} from '../utils/mutabaahHomeUtils';
import {
  getDefaultTahfidzPrograms,
  isTargetActive,
  isTargetPublished,
  mergeProgramsWithDefaults,
} from '../utils/tahfidzProgramUtils';
import type {
  AcademicYear,
  FamilyAccount,
  FamilyLink,
  IntegratedReport,
  MutabaahAchievementCode,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahRecord,
  SemesterType,
  TahfidzPracticeNote,
  TahfidzPracticeStatus,
  TahfidzProgram,
  TahfidzRecord,
  TahfidzStageVerification,
  TahfidzTarget,
} from '../types';

function familyAccountsCol(schoolId: string) {
  return `schools/${schoolId}/familyAccounts`;
}

function familyLinksCol(schoolId: string) {
  return `schools/${schoolId}/familyLinks`;
}

function academicYearsCol(schoolId: string) {
  return `schools/${schoolId}/academicYears`;
}

function indicatorsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahIndicators`;
}

function homeReportsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahHomeReports`;
}

function recordsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahRecords`;
}

/**
 * Finds the active familyAccount bound to a verified Google user (by UID first, then by email).
 * On first verified sign-in matching linkedGoogleEmail, atomically binds linkedAuthUid once.
 * Returns null if no active family account matches (strangers see zero school/student data).
 */
export async function findAndClaimParentFamilyAccount(
  schoolId: string,
  uid: string,
  verifiedEmail: string
): Promise<FamilyAccount | null> {
  const cleanEmail = normalizeGoogleEmail(verifiedEmail);
  const path = familyAccountsCol(schoolId);

  try {
    // 1. Check already-bound UID first
    const byUidQuery = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('isActive', '==', true),
      where('linkedAuthUid', '==', uid),
      limit(1)
    );
    const byUidSnap = await getDocs(byUidQuery);
    if (!byUidSnap.empty) {
      const d = byUidSnap.docs[0];
      await ensureParentBinding(schoolId, uid, d.id);
      return { id: d.id, ...(d.data() as Omit<FamilyAccount, 'id'>) };
    }

    if (!cleanEmail) return null;

    // 2. Otherwise match Admin-registered verified Google email and claim UID once
    const byEmailQuery = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('isActive', '==', true),
      where('linkedGoogleEmail', '==', cleanEmail),
      limit(1)
    );
    const byEmailSnap = await getDocs(byEmailQuery);
    if (byEmailSnap.empty) return null;

    const d = byEmailSnap.docs[0];
    const data = d.data() as Omit<FamilyAccount, 'id'>;

    // Prevent claiming if bound to a different UID already
    if (data.linkedAuthUid && data.linkedAuthUid !== uid) {
      return null;
    }

    if (!data.linkedAuthUid) {
      await updateDoc(doc(db, path, d.id), {
        linkedAuthUid: uid,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    }

    await ensureParentBinding(schoolId, uid, d.id);

    return {
      id: d.id,
      ...data,
      linkedAuthUid: uid,
    };
  } catch (err) {
    // Non-matching queries or inactive family accounts fail with permission-denied cleanly
    console.warn('Pencarian akun keluarga tidak ditemukan atau akses ditolak:', err);
    return null;
  }
}

async function ensureParentBinding(
  schoolId: string,
  uid: string,
  familyId: string
): Promise<boolean> {
  if (!uid || !familyId) return false;
  try {
    const bindingRef = doc(db, `schools/${schoolId}/parentBindings`, uid);
    const snap = await getDoc(bindingRef).catch(() => null);
    if (snap && snap.exists() && snap.data()?.familyId === familyId) {
      return true;
    }
    await setDoc(bindingRef, {
      schoolId,
      familyId,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn('Gagal menyinkronkan tautan akses baca orang tua:', err);
    return false;
  }
}

export async function loadParentPortalContext(
  schoolId: string,
  family: FamilyAccount,
  actorUid?: string
): Promise<{
  activeLinks: FamilyLink[];
  activeYear: AcademicYear | null;
  indicators: MutabaahIndicator[];
}> {
  try {
    if (actorUid) {
      await ensureParentBinding(schoolId, actorUid, family.id);
    }

    const [linksSnap, yearsSnap, indSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, familyLinksCol(schoolId)),
          where('schoolId', '==', schoolId),
          where('familyId', '==', family.id),
          where('isActive', '==', true),
          limit(20)
        )
      ),
      getDocs(
        query(
          collection(db, academicYearsCol(schoolId)),
          where('schoolId', '==', schoolId),
          limit(25)
        )
      ),
      getDocs(
        query(
          collection(db, indicatorsCol(schoolId)),
          where('schoolId', '==', schoolId),
          limit(200)
        )
      ),
    ]);

    const activeLinks = linksSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyLink, 'id'>) }))
      .filter((l) => family.linkedStudentIds.includes(l.studentId))
      .sort((a, b) => a.studentName.localeCompare(b.studentName, 'id'));

    const years = yearsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicYear, 'id'>) }))
      .sort(
        (a, b) =>
          (b.startDate || '').localeCompare(a.startDate || '') ||
          b.name.localeCompare(a.name)
      );
    const activeYear = years.find((y) => y.isActive) || years[0] || null;

    const indicators = indSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MutabaahIndicator, 'id'>) }))
      .filter((i) => i.isActive)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    return { activeLinks, activeYear, indicators };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, familyLinksCol(schoolId));
  }
}

export async function loadParentChildMutabaahData(
  schoolId: string,
  academicYearId: string,
  familyId: string,
  studentId: string
): Promise<{
  reports: MutabaahHomeReport[];
  records: MutabaahRecord[];
}> {
  try {
    const [repSnap, recSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, homeReportsCol(schoolId)),
          where('schoolId', '==', schoolId),
          where('familyAccountId', '==', familyId),
          where('studentId', '==', studentId),
          limit(100)
        )
      ),
      getDocs(
        query(
          collection(db, recordsCol(schoolId)),
          where('schoolId', '==', schoolId),
          where('familyAccountId', '==', familyId),
          where('studentId', '==', studentId),
          where('observationSource', '==', 'PORTAL_ORANG_TUA'),
          limit(500)
        )
      ),
    ]);

    const reports = repSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MutabaahHomeReport, 'id'>) }))
      .filter((r) => r.academicYearId === academicYearId)
      .sort((a, b) => {
        if (a.weekStart !== b.weekStart) return b.weekStart.localeCompare(a.weekStart);
        return (toMillis(b.updatedAt) || 0) - (toMillis(a.updatedAt) || 0);
      });

    const records = recSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MutabaahRecord, 'id'>) }))
      .filter((r) => r.academicYearId === academicYearId && !r.isDeleted);

    return { reports, records };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, homeReportsCol(schoolId));
  }
}

export interface SaveParentWeeklyReportParams {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  family: FamilyAccount;
  childLink: FamilyLink;
  actorUid: string;
  weekStart: string;
  weekEnd: string;
  summaryNotes: string;
  targetStatus: 'draft' | 'masuk';
  indicators: MutabaahIndicator[];
  /** Key: `${indicatorId}|${isoDate}`. Null/omitted means unmonitored (never saved as BELUM). */
  matrixValues: Record<string, MutabaahAchievementCode | null>;
  existingRecords: MutabaahRecord[];
}

export async function saveParentWeeklyReport(
  params: SaveParentWeeklyReportParams
): Promise<{ reportId: string; savedRecords: number }> {
  const {
    schoolId,
    academicYearId,
    semester,
    family,
    childLink,
    actorUid,
    weekStart,
    weekEnd,
    summaryNotes,
    targetStatus,
    indicators,
    matrixValues,
    existingRecords,
  } = params;

  const reportId = makeMutabaahHomeReportId(academicYearId, childLink.studentId, weekStart);
  const reportRef = doc(db, homeReportsCol(schoolId), reportId);
  const docPath = `${homeReportsCol(schoolId)}/${reportId}`;

  try {
    const existingRepSnap = await getDoc(reportRef);
    const existingRep = existingRepSnap.exists()
      ? (existingRepSnap.data() as MutabaahHomeReport)
      : null;

    if (existingRep) {
      if (existingRep.isLocked || existingRep.status === 'terverifikasi') {
        throw new Error(
          'Laporan pekan ini sudah diverifikasi oleh Guru PAI dan tidak dapat diubah lagi.'
        );
      }
      if (existingRep.channel === 'KARTU_CETAK') {
        throw new Error(
          'Laporan pekan ini sudah direkap melalui Kartu Mutaba\'ah Cetak oleh Guru PAI.'
        );
      }
      if (existingRep.status === 'masuk') {
        throw new Error(
          'Laporan pekan ini sudah dikirim dan sedang menunggu pemeriksaan Guru PAI.'
        );
      }
    }

    const indicatorMap = new Map(indicators.map((i) => [i.id, i]));
    const existingRecById = new Map(existingRecords.map((r) => [r.id, r]));
    const cleanGuardian = (family.guardianName || 'Orang Tua / Wali').trim().slice(0, 120);
    const cleanSummary = summaryNotes.trim().slice(0, 500);
    const nowIso = new Date().toISOString();
    const counts = countDraftMatrixCodes(matrixValues, indicators.length * 7);

    const batch = writeBatch(db);
    let savedRecords = 0;

    for (const [cellKey, code] of Object.entries(matrixValues)) {
      if (!code) continue; // Strictly never save unmonitored as BELUM
      const [indicatorId, date] = cellKey.split('|');
      const indicator = indicatorMap.get(indicatorId);
      if (!indicator || !date) continue;

      const recId = makeMutabaahRecordId(
        academicYearId,
        childLink.studentId,
        indicatorId,
        date,
        'PORTAL_ORANG_TUA'
      );
      const recRef = doc(db, recordsCol(schoolId), recId);
      const prevRec = existingRecById.get(recId);

      if (prevRec && !prevRec.isDeleted && prevRec.achievementCode === code) {
        continue;
      }

      if (prevRec) {
        batch.update(recRef, {
          classId: childLink.classId,
          className: childLink.className.trim().slice(0, 40),
          grade: childLink.grade,
          phase: childLink.phase,
          studentName: childLink.studentName.trim().slice(0, 150),
          indicatorLabel: indicator.label.trim().slice(0, 120),
          indicatorCategory: indicator.category,
          achievementCode: code,
          notes: 'Laporan rumah · Portal Orang Tua',
          recordedByName: cleanGuardian,
          revisionCount: Math.min(100, (prevRec.revisionCount || 1) + 1),
          lastChangeReason: 'Pembaruan oleh orang tua melalui Portal',
          updatedAt: serverTimestamp(),
          updatedBy: actorUid,
        });
      } else {
        batch.set(recRef, {
          schoolId,
          academicYearId,
          semester,
          classId: childLink.classId,
          className: childLink.className.trim().slice(0, 40),
          grade: childLink.grade,
          phase: childLink.phase,
          studentId: childLink.studentId,
          studentName: childLink.studentName.trim().slice(0, 150),
          date,
          indicatorId,
          indicatorLabel: indicator.label.trim().slice(0, 120),
          indicatorCategory: indicator.category,
          location: 'rumah',
          achievementCode: code,
          observationSource: 'PORTAL_ORANG_TUA',
          notes: 'Laporan rumah · Portal Orang Tua',
          recordedByName: cleanGuardian,
          revisionCount: 1,
          lastChangeReason: 'Input awal orang tua melalui Portal',
          isDeleted: false,
          familyAccountId: family.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actorUid,
          updatedBy: actorUid,
        });
      }
      savedRecords += 1;
    }

    if (existingRep) {
      batch.update(reportRef, {
        semester,
        classId: childLink.classId,
        className: childLink.className.trim().slice(0, 40),
        grade: childLink.grade,
        phase: childLink.phase,
        studentName: childLink.studentName.trim().slice(0, 150),
        status: targetStatus,
        summaryNotes: cleanSummary,
        submittedAtIso: targetStatus === 'masuk' ? nowIso : existingRep.submittedAtIso || '',
        inputByUid: actorUid,
        inputByName: cleanGuardian,
        recordCount: counts.recordCount,
        mCount: counts.mCount,
        bCount: counts.bCount,
        belumCount: counts.belumCount,
        emptyCount: counts.emptyCount,
        revisionCount: Math.min(100, (existingRep.revisionCount || 1) + 1),
        lastChangeReason:
          targetStatus === 'masuk'
            ? 'Pengiriman laporan mingguan oleh orang tua'
            : 'Simpan draf oleh orang tua',
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
    } else {
      batch.set(reportRef, {
        schoolId,
        academicYearId,
        semester,
        classId: childLink.classId,
        className: childLink.className.trim().slice(0, 40),
        grade: childLink.grade,
        phase: childLink.phase,
        studentId: childLink.studentId,
        studentName: childLink.studentName.trim().slice(0, 150),
        weekStart,
        weekEnd,
        channel: 'PORTAL_ORANG_TUA',
        status: targetStatus,
        receivedDate: '',
        cardReference: '',
        summaryNotes: cleanSummary,
        clarificationNote: '',
        submittedAtIso: targetStatus === 'masuk' ? nowIso : '',
        inputByUid: actorUid,
        inputByName: cleanGuardian,
        verifiedByUid: '',
        verifiedByName: '',
        verifiedAtIso: '',
        isLocked: false,
        familyAccountId: family.id,
        familyCode: family.familyCode,
        recordCount: counts.recordCount,
        mCount: counts.mCount,
        bCount: counts.bCount,
        belumCount: counts.belumCount,
        emptyCount: counts.emptyCount,
        revisionCount: 1,
        lastChangeReason:
          targetStatus === 'masuk'
            ? 'Pengiriman laporan mingguan oleh orang tua'
            : 'Simpan draf oleh orang tua',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actorUid,
        updatedBy: actorUid,
      });
    }

    await batch.commit();
    return { reportId, savedRecords };
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('laporan pekan ini')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

/**
 * Strictly read-only query returning ONLY published (`diterbitkan`) reports
 * belonging to the specified child and actively linked family account.
 */
export async function loadParentChildPublishedReports(
  schoolId: string,
  familyId: string,
  studentId: string
): Promise<IntegratedReport[]> {
  const path = `schools/${schoolId}/reports`;
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('publishedFamilyId', '==', familyId),
      where('studentId', '==', studentId),
      where('status', '==', 'diterbitkan'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<IntegratedReport, 'id'>) }))
      .sort((a, b) => (b.publishedAtIso || '').localeCompare(a.publishedAtIso || ''));
  } catch (error) {
    console.warn('Gagal memuat rapor terbit anak:', error);
    return [];
  }
}

/**
 * Strictly read-only query against existing Tahfidz collections (`tahfidzRecords`
 * and `tahfidzTargets`) plus `tahfidzPrograms`, `tahfidzStageVerifications`, and
 * parent's own `tahfidzPracticeNotes`.
 * Firestore Security Rules verify live familyId/studentId ownership via
 * `parentBindings/{uid}` -> `familyAccounts/{familyId}` and hide unpublished drafts.
 */
export async function loadParentChildTahfidzData(
  schoolId: string,
  academicYearId: string,
  studentId: string,
  classId: string,
  familyId?: string,
  actorUid?: string
): Promise<{
  records: TahfidzRecord[];
  targets: TahfidzTarget[];
  programs: TahfidzProgram[];
  stageVerifications: TahfidzStageVerification[];
  practiceNotes: TahfidzPracticeNote[];
}> {
  const recPath = `schools/${schoolId}/tahfidzRecords`;
  const tgtPath = `schools/${schoolId}/tahfidzTargets`;
  const progPath = `schools/${schoolId}/tahfidzPrograms`;
  const verPath = `schools/${schoolId}/tahfidzStageVerifications`;
  const notePath = `schools/${schoolId}/tahfidzPracticeNotes`;

  const fetchRecords = () =>
    getDocs(
      query(
        collection(db, recPath),
        where('schoolId', '==', schoolId),
        where('academicYearId', '==', academicYearId),
        where('studentId', '==', studentId),
        limit(500)
      )
    );

  const fetchTargets = () =>
    Promise.all([
      getDocs(
        query(
          collection(db, tgtPath),
          where('schoolId', '==', schoolId),
          where('academicYearId', '==', academicYearId),
          where('scope', '==', 'student'),
          where('studentId', '==', studentId),
          where('isPublished', '==', true),
          limit(100)
        )
      ).catch((err) => {
        console.warn('Gagal memuat target tahfidz individual:', err);
        return null;
      }),
      classId
        ? getDocs(
            query(
              collection(db, tgtPath),
              where('schoolId', '==', schoolId),
              where('academicYearId', '==', academicYearId),
              where('scope', '==', 'class'),
              where('classId', '==', classId),
              where('isPublished', '==', true),
              limit(100)
            )
          ).catch((err) => {
            console.warn('Gagal memuat target tahfidz kelas:', err);
            return null;
          })
        : Promise.resolve(null),
    ]);

  try {
    if (actorUid && familyId) {
      await ensureParentBinding(schoolId, actorUid, familyId);
    }

    let recSnap;
    try {
      recSnap = await fetchRecords();
    } catch (recErr) {
      // Self-heal once if parentBindings doc was missing/stale during login
      if (actorUid && familyId) {
        const synced = await ensureParentBinding(schoolId, actorUid, familyId);
        if (synced) {
          recSnap = await fetchRecords();
        } else {
          throw recErr;
        }
      } else {
        throw recErr;
      }
    }

    const [[stuTgtSnap, clsTgtSnap], progSnap, verSnap, noteSnap] = await Promise.all([
      fetchTargets(),
      getDocs(
        query(collection(db, progPath), where('schoolId', '==', schoolId), limit(30))
      ).catch(() => null),
      getDocs(
        query(
          collection(db, verPath),
          where('schoolId', '==', schoolId),
          where('studentId', '==', studentId),
          limit(30)
        )
      ).catch(() => null),
      familyId
        ? getDocs(
            query(
              collection(db, notePath),
              where('schoolId', '==', schoolId),
              where('familyAccountId', '==', familyId),
              where('studentId', '==', studentId),
              limit(100)
            )
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    const records = recSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<TahfidzRecord, 'id'>) }))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (toMillis(b.updatedAt) || 0) - (toMillis(a.updatedAt) || 0);
      });

    const targetMap = new Map<string, TahfidzTarget>();
    if (stuTgtSnap) {
      for (const d of stuTgtSnap.docs) {
        const t = { id: d.id, ...(d.data() as Omit<TahfidzTarget, 'id'>) };
        if (isTargetActive(t) && isTargetPublished(t)) targetMap.set(d.id, t);
      }
    }
    if (clsTgtSnap) {
      for (const d of clsTgtSnap.docs) {
        const t = { id: d.id, ...(d.data() as Omit<TahfidzTarget, 'id'>) };
        if (isTargetActive(t) && isTargetPublished(t)) targetMap.set(d.id, t);
      }
    }

    const targets = Array.from(targetMap.values()).sort(
      (a, b) => b.surahNumber - a.surahNumber || a.startVerse - b.startVerse
    );

    const customProgs = progSnap
      ? progSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TahfidzProgram, 'id'>) }))
      : [];
    const programs =
      customProgs.length > 0
        ? mergeProgramsWithDefaults(schoolId, customProgs)
        : getDefaultTahfidzPrograms(schoolId);

    const stageVerifications = verSnap
      ? verSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TahfidzStageVerification, 'id'>),
        }))
      : [];

    const practiceNotes = noteSnap
      ? noteSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TahfidzPracticeNote, 'id'>),
        }))
      : [];

    return { records, targets, programs, stageVerifications, practiceNotes };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, recPath);
  }
}

/**
 * Allows a linked parent to save home-practice readiness information (e.g. "Siap Disetorkan")
 * strictly separated from official teacher targets, evaluations, and verification status.
 */
export async function saveParentTahfidzPracticeNote(params: {
  schoolId: string;
  academicYearId: string;
  familyAccountId: string;
  studentId: string;
  targetId: string;
  practiceStatus: TahfidzPracticeStatus;
  note: string;
  actorUid: string;
  actorName: string;
}): Promise<TahfidzPracticeNote> {
  const {
    schoolId,
    academicYearId,
    familyAccountId,
    studentId,
    targetId,
    practiceStatus,
    note,
    actorUid,
    actorName,
  } = params;
  const id = `tpn-${studentId}-${targetId}`.slice(0, 120);
  const path = `schools/${schoolId}/tahfidzPracticeNotes`;
  const payload = {
    schoolId,
    academicYearId,
    familyAccountId,
    studentId,
    targetId,
    practiceStatus,
    note: note.trim().slice(0, 250),
    updatedByUid: actorUid,
    updatedByName: (actorName || 'Orang Tua').trim().slice(0, 120),
    updatedAtIso: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, path, id), payload);
    return { id, ...payload, updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${path}/${id}`);
  }
}


