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
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import { generateClientTxId, toMillis } from '../utils/syncLogic';
import {
  makeReflectionId,
  makeSklAssessmentId,
} from '../utils/mutabaahAnalysisUtils';
import type { MutabaahActorContext } from './mutabaahRepository';
import type {
  ClassRoom,
  MutabaahFollowUp,
  MutabaahFollowUpNeedType,
  MutabaahFollowUpStatus,
  MutabaahHomeReport,
  MutabaahPortfolioEvidenceType,
  MutabaahPortfolioItem,
  MutabaahPortfolioVerificationStatus,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahReflectionSource,
  MutabaahReflectionStatus,
  MutabaahSklAssessment,
  MutabaahSklCategory,
  MutabaahSklRecommendation,
  MutabaahSklStatus,
  SemesterType,
  Student,
} from '../types';

function reflectionsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahReflections`;
}
function sklCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahSklAssessments`;
}
function followUpsCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahFollowUps`;
}
function portfolioCol(schoolId: string) {
  return `schools/${schoolId}/mutabaahPortfolioItems`;
}

// ------------------------------------------------------------------
// 1. Year-scoped bounded lists (Spark Plan friendly)
// ------------------------------------------------------------------
export async function listMutabaahReflections(
  schoolId: string,
  academicYearId: string,
  maxItems = 500
): Promise<MutabaahReflection[]> {
  const path = reflectionsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(Math.max(1, Math.min(1000, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MutabaahReflection, 'id'>) }))
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listMutabaahSklAssessments(
  schoolId: string,
  academicYearId: string,
  maxItems = 500
): Promise<MutabaahSklAssessment[]> {
  const path = sklCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(Math.max(1, Math.min(1000, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MutabaahSklAssessment, 'id'>) }))
      .sort((a, b) => a.studentName.localeCompare(b.studentName, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listMutabaahFollowUps(
  schoolId: string,
  academicYearId: string,
  maxItems = 500
): Promise<MutabaahFollowUp[]> {
  const path = followUpsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(Math.max(1, Math.min(1000, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MutabaahFollowUp, 'id'>) }))
      .sort((a, b) => (toMillis(b.updatedAt) || 0) - (toMillis(a.updatedAt) || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listMutabaahPortfolioItems(
  schoolId: string,
  academicYearId: string,
  maxItems = 600
): Promise<MutabaahPortfolioItem[]> {
  const path = portfolioCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      where('academicYearId', '==', academicYearId),
      limit(Math.max(1, Math.min(1000, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MutabaahPortfolioItem, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------------
// 2. Longitudinal student-scoped reads (across all academic years)
// ------------------------------------------------------------------
export async function loadLongitudinalMutabaahForStudent(
  schoolId: string,
  studentId: string
): Promise<{
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  reflections: MutabaahReflection[];
  sklAssessments: MutabaahSklAssessment[];
  followUps: MutabaahFollowUp[];
  portfolioItems: MutabaahPortfolioItem[];
}> {
  const fetchByStudent = async <T extends { id: string }>(
    colPath: string,
    maxDocs: number
  ): Promise<T[]> => {
    try {
      const q = query(
        collection(db, colPath),
        where('schoolId', '==', schoolId),
        where('studentId', '==', studentId),
        limit(maxDocs)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  };

  const [records, homeReports, reflections, sklAssessments, followUps, portfolioItems] =
    await Promise.all([
      fetchByStudent<MutabaahRecord>(`schools/${schoolId}/mutabaahRecords`, 1200),
      fetchByStudent<MutabaahHomeReport>(`schools/${schoolId}/mutabaahHomeReports`, 250),
      fetchByStudent<MutabaahReflection>(reflectionsCol(schoolId), 200),
      fetchByStudent<MutabaahSklAssessment>(sklCol(schoolId), 40),
      fetchByStudent<MutabaahFollowUp>(followUpsCol(schoolId), 120),
      fetchByStudent<MutabaahPortfolioItem>(portfolioCol(schoolId), 250),
    ]);

  return { records, homeReports, reflections, sklAssessments, followUps, portfolioItems };
}

// ------------------------------------------------------------------
// 3. Upsert & Verify Student Reflection
// ------------------------------------------------------------------
export async function saveMutabaahReflection(params: {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classRoom: ClassRoom;
  student: Student;
  weekStart: string;
  weekEnd: string;
  date: string;
  goodHabit: string;
  needsImprovement: string;
  nextWeekStep: string;
  source: MutabaahReflectionSource;
  status: MutabaahReflectionStatus;
  teacherNote: string;
  actor: MutabaahActorContext;
}): Promise<{ id: string }> {
  const id = makeReflectionId(params.academicYearId, params.student.id, params.weekStart);
  const colPath = reflectionsCol(params.schoolId);
  const docRef = doc(db, colPath, id);
  const cleanActor = params.actor.actorName.trim().slice(0, 120) || 'Guru PAI';
  const nowIso = new Date().toISOString();
  const isVerified = params.status === 'diperiksa';

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const prev = snap.data() as MutabaahReflection;
      await updateDoc(docRef, {
        semester: params.semester,
        classId: params.classRoom.id,
        className: params.classRoom.name.trim().slice(0, 40),
        grade: params.classRoom.grade,
        phase: params.classRoom.phase,
        studentName: params.student.fullName.trim().slice(0, 150),
        date: params.date,
        goodHabit: params.goodHabit.trim().slice(0, 500),
        needsImprovement: params.needsImprovement.trim().slice(0, 500),
        nextWeekStep: params.nextWeekStep.trim().slice(0, 500),
        source: params.source,
        status: params.status,
        teacherNote: params.teacherNote.trim().slice(0, 500),
        verifiedByUid: isVerified ? params.actor.actorUid : prev.verifiedByUid || '',
        verifiedByName: isVerified ? cleanActor : prev.verifiedByName || '',
        verifiedAtIso: isVerified ? nowIso : prev.verifiedAtIso || '',
        revisionCount: Math.min(100, (prev.revisionCount || 1) + 1),
        updatedAt: serverTimestamp(),
        updatedBy: params.actor.actorUid,
      });
    } else {
      await setDoc(docRef, {
        schoolId: params.schoolId,
        academicYearId: params.academicYearId,
        semester: params.semester,
        classId: params.classRoom.id,
        className: params.classRoom.name.trim().slice(0, 40),
        grade: params.classRoom.grade,
        phase: params.classRoom.phase,
        studentId: params.student.id,
        studentName: params.student.fullName.trim().slice(0, 150),
        weekStart: params.weekStart,
        weekEnd: params.weekEnd,
        date: params.date,
        goodHabit: params.goodHabit.trim().slice(0, 500),
        needsImprovement: params.needsImprovement.trim().slice(0, 500),
        nextWeekStep: params.nextWeekStep.trim().slice(0, 500),
        source: params.source,
        status: params.status,
        teacherNote: params.teacherNote.trim().slice(0, 500),
        verifiedByUid: isVerified ? params.actor.actorUid : '',
        verifiedByName: isVerified ? cleanActor : '',
        verifiedAtIso: isVerified ? nowIso : '',
        revisionCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: params.actor.actorUid,
        updatedBy: params.actor.actorUid,
      });
    }
    return { id };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${colPath}/${id}`);
  }
}

// ------------------------------------------------------------------
// 4. Save / Lock / Admin-Reopen Teacher SKL Assessment
// ------------------------------------------------------------------
export async function saveMutabaahSklAssessment(params: {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classRoom: ClassRoom;
  student: Student;
  recommendedCategory: MutabaahSklRecommendation;
  recommendationReason: string;
  finalCategory: MutabaahSklCategory;
  teacherRationale: string;
  evidenceSummary: string;
  monitoredCount: number;
  unmonitoredCount: number;
  homeMonitoredCount: number;
  schoolMonitoredCount: number;
  reflectionCount: number;
  verifiedReportCount: number;
  status: MutabaahSklStatus;
  changeReason: string;
  actor: MutabaahActorContext;
}): Promise<{ id: string }> {
  const id = makeSklAssessmentId(params.academicYearId, params.semester, params.student.id);
  const colPath = sklCol(params.schoolId);
  const docRef = doc(db, colPath, id);
  const cleanActor = params.actor.actorName.trim().slice(0, 120) || 'Guru PAI';
  const nowIso = new Date().toISOString();

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const prev = snap.data() as MutabaahSklAssessment;
      if (prev.status === 'dikunci') {
        throw new Error(
          'Penetapan SKL ini sudah dikunci. Admin harus membukanya kembali terlebih dahulu jika ada koreksi.'
        );
      }
      await updateDoc(docRef, {
        classId: params.classRoom.id,
        className: params.classRoom.name.trim().slice(0, 40),
        grade: params.classRoom.grade,
        phase: params.classRoom.phase,
        studentName: params.student.fullName.trim().slice(0, 150),
        recommendedCategory: params.recommendedCategory,
        recommendationReason: params.recommendationReason.trim().slice(0, 600),
        finalCategory: params.finalCategory,
        teacherRationale: params.teacherRationale.trim().slice(0, 800),
        evidenceSummary: params.evidenceSummary.trim().slice(0, 600),
        monitoredCount: Math.max(0, Math.round(params.monitoredCount)),
        unmonitoredCount: Math.max(0, Math.round(params.unmonitoredCount)),
        homeMonitoredCount: Math.max(0, Math.round(params.homeMonitoredCount)),
        schoolMonitoredCount: Math.max(0, Math.round(params.schoolMonitoredCount)),
        reflectionCount: Math.max(0, Math.round(params.reflectionCount)),
        verifiedReportCount: Math.max(0, Math.round(params.verifiedReportCount)),
        status: params.status,
        decidedByUid: params.actor.actorUid,
        decidedByName: cleanActor,
        decidedAtIso: nowIso,
        revisionCount: Math.min(100, (prev.revisionCount || 1) + 1),
        lastChangeReason: (params.changeReason || 'Pembaruan penetapan SKL').trim().slice(0, 250),
        updatedAt: serverTimestamp(),
        updatedBy: params.actor.actorUid,
      });
    } else {
      await setDoc(docRef, {
        schoolId: params.schoolId,
        academicYearId: params.academicYearId,
        semester: params.semester,
        classId: params.classRoom.id,
        className: params.classRoom.name.trim().slice(0, 40),
        grade: params.classRoom.grade,
        phase: params.classRoom.phase,
        studentId: params.student.id,
        studentName: params.student.fullName.trim().slice(0, 150),
        recommendedCategory: params.recommendedCategory,
        recommendationReason: params.recommendationReason.trim().slice(0, 600),
        finalCategory: params.finalCategory,
        teacherRationale: params.teacherRationale.trim().slice(0, 800),
        evidenceSummary: params.evidenceSummary.trim().slice(0, 600),
        monitoredCount: Math.max(0, Math.round(params.monitoredCount)),
        unmonitoredCount: Math.max(0, Math.round(params.unmonitoredCount)),
        homeMonitoredCount: Math.max(0, Math.round(params.homeMonitoredCount)),
        schoolMonitoredCount: Math.max(0, Math.round(params.schoolMonitoredCount)),
        reflectionCount: Math.max(0, Math.round(params.reflectionCount)),
        verifiedReportCount: Math.max(0, Math.round(params.verifiedReportCount)),
        status: params.status,
        decidedByUid: params.actor.actorUid,
        decidedByName: cleanActor,
        decidedAtIso: nowIso,
        revisionCount: 1,
        lastChangeReason: (params.changeReason || 'Penetapan awal SKL').trim().slice(0, 250),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: params.actor.actorUid,
        updatedBy: params.actor.actorUid,
      });
    }
    return { id };
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('dikunci')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `${colPath}/${id}`);
  }
}

export async function reopenMutabaahSklAssessment(params: {
  schoolId: string;
  assessment: MutabaahSklAssessment;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const cleanReason = params.reason.trim().slice(0, 250);
  if (cleanReason.length < 3) {
    throw new Error('Alasan pembukaan kembali wajib minimal 3 karakter.');
  }
  const path = `${sklCol(params.schoolId)}/${params.assessment.id}`;
  try {
    await updateDoc(doc(db, sklCol(params.schoolId), params.assessment.id), {
      status: 'ditetapkan',
      revisionCount: Math.min(100, (params.assessment.revisionCount || 1) + 1),
      lastChangeReason: cleanReason,
      updatedAt: serverTimestamp(),
      updatedBy: params.actor.actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ------------------------------------------------------------------
// 5. Follow-up & Coaching Notes (Supportive, no hard delete)
// ------------------------------------------------------------------
export async function saveMutabaahFollowUp(params: {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  existing?: MutabaahFollowUp;
  classRoom: ClassRoom;
  student: Student;
  indicatorId: string;
  indicatorLabel: string;
  needType: MutabaahFollowUpNeedType;
  finding: string;
  coachingPlan: string;
  involvedParties: string;
  targetDate: string;
  evaluationDate: string;
  outcome: string;
  status: MutabaahFollowUpStatus;
  actor: MutabaahActorContext;
}): Promise<{ id: string }> {
  const colPath = followUpsCol(params.schoolId);
  const id = params.existing?.id || `mfu-${generateClientTxId().slice(0, 14)}`;
  const docRef = doc(db, colPath, id);
  const cleanActor = params.actor.actorName.trim().slice(0, 120) || 'Guru PAI';

  try {
    if (params.existing) {
      await updateDoc(docRef, {
        semester: params.semester,
        classId: params.classRoom.id,
        className: params.classRoom.name.trim().slice(0, 40),
        grade: params.classRoom.grade,
        phase: params.classRoom.phase,
        studentName: params.student.fullName.trim().slice(0, 150),
        indicatorId: params.indicatorId.trim().slice(0, 128),
        indicatorLabel: params.indicatorLabel.trim().slice(0, 120),
        needType: params.needType,
        finding: params.finding.trim().slice(0, 500),
        coachingPlan: params.coachingPlan.trim().slice(0, 600),
        involvedParties: params.involvedParties.trim().slice(0, 200),
        targetDate: params.targetDate.trim(),
        evaluationDate: params.evaluationDate.trim(),
        outcome: params.outcome.trim().slice(0, 500),
        status: params.status,
        creatorName: cleanActor,
        revisionCount: Math.min(100, (params.existing.revisionCount || 1) + 1),
        updatedAt: serverTimestamp(),
        updatedBy: params.actor.actorUid,
      });
    } else {
      await setDoc(docRef, {
        schoolId: params.schoolId,
        academicYearId: params.academicYearId,
        semester: params.semester,
        classId: params.classRoom.id,
        className: params.classRoom.name.trim().slice(0, 40),
        grade: params.classRoom.grade,
        phase: params.classRoom.phase,
        studentId: params.student.id,
        studentName: params.student.fullName.trim().slice(0, 150),
        indicatorId: params.indicatorId.trim().slice(0, 128),
        indicatorLabel: params.indicatorLabel.trim().slice(0, 120),
        needType: params.needType,
        finding: params.finding.trim().slice(0, 500),
        coachingPlan: params.coachingPlan.trim().slice(0, 600),
        involvedParties: params.involvedParties.trim().slice(0, 200),
        targetDate: params.targetDate.trim(),
        evaluationDate: params.evaluationDate.trim(),
        outcome: params.outcome.trim().slice(0, 500),
        status: params.status,
        creatorName: cleanActor,
        revisionCount: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: params.actor.actorUid,
        updatedBy: params.actor.actorUid,
      });
    }
    return { id };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${colPath}/${id}`);
  }
}

// ------------------------------------------------------------------
// 6. Portfolio Curated Items (No hard delete — archive instead)
// ------------------------------------------------------------------
export async function createMutabaahPortfolioItem(params: {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classRoom: ClassRoom;
  student: Student;
  indicatorId: string;
  indicatorLabel: string;
  date: string;
  evidenceType: MutabaahPortfolioEvidenceType;
  source: string;
  title: string;
  summary: string;
  evidenceUrl: string;
  verificationStatus: MutabaahPortfolioVerificationStatus;
  actor: MutabaahActorContext;
}): Promise<{ id: string }> {
  const colPath = portfolioCol(params.schoolId);
  const id = `mpf-${generateClientTxId().slice(0, 14)}`;
  const cleanActor = params.actor.actorName.trim().slice(0, 120) || 'Guru PAI';
  const isVerified = params.verificationStatus === 'terverifikasi';

  try {
    await setDoc(doc(db, colPath, id), {
      schoolId: params.schoolId,
      academicYearId: params.academicYearId,
      semester: params.semester,
      classId: params.classRoom.id,
      className: params.classRoom.name.trim().slice(0, 40),
      grade: params.classRoom.grade,
      phase: params.classRoom.phase,
      studentId: params.student.id,
      studentName: params.student.fullName.trim().slice(0, 150),
      indicatorId: params.indicatorId.trim().slice(0, 128),
      indicatorLabel: params.indicatorLabel.trim().slice(0, 120),
      date: params.date.trim(),
      evidenceType: params.evidenceType,
      source: params.source.trim().slice(0, 80),
      title: params.title.trim().slice(0, 160),
      summary: params.summary.trim().slice(0, 800),
      evidenceUrl: params.evidenceUrl.trim().slice(0, 500),
      creatorName: cleanActor,
      verificationStatus: params.verificationStatus,
      verifiedByUid: isVerified ? params.actor.actorUid : '',
      verifiedByName: isVerified ? cleanActor : '',
      verifiedAtIso: isVerified ? new Date().toISOString() : '',
      isArchived: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: params.actor.actorUid,
      updatedBy: params.actor.actorUid,
    });
    return { id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${colPath}/${id}`);
  }
}

export async function updateMutabaahPortfolioVerification(params: {
  schoolId: string;
  item: MutabaahPortfolioItem;
  verificationStatus: MutabaahPortfolioVerificationStatus;
  actor: MutabaahActorContext;
}): Promise<void> {
  const path = `${portfolioCol(params.schoolId)}/${params.item.id}`;
  const cleanActor = params.actor.actorName.trim().slice(0, 120) || 'Guru PAI';
  const isVerified =
    params.verificationStatus === 'diperiksa' || params.verificationStatus === 'terverifikasi';
  try {
    await updateDoc(doc(db, portfolioCol(params.schoolId), params.item.id), {
      verificationStatus: params.verificationStatus,
      verifiedByUid: isVerified ? params.actor.actorUid : '',
      verifiedByName: isVerified ? cleanActor : '',
      verifiedAtIso: isVerified ? new Date().toISOString() : '',
      updatedAt: serverTimestamp(),
      updatedBy: params.actor.actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
