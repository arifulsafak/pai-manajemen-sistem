import {
  collection,
  doc,
  getDoc,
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
  isValidGoogleEmail,
  makeFamilyAccountId,
  makeFamilyLinkId,
  normalizeFamilyCode,
  normalizeGoogleEmail,
} from '../utils/mutabaahFamilyUtils';
import { normalizeStudentPhotoUrl } from '../utils/studentPhotoUtils';
import type { MutabaahActorContext } from './mutabaahRepository';
import type {
  ClassRoom,
  FamilyAccount,
  FamilyLink,
  FamilyLinkAction,
  FamilyLinkLog,
  Student,
} from '../types';

function familyAccountsCol(schoolId: string) {
  return `schools/${schoolId}/familyAccounts`;
}

function familyLinksCol(schoolId: string) {
  return `schools/${schoolId}/familyLinks`;
}

function familyLinkLogsCol(schoolId: string) {
  return `schools/${schoolId}/familyLinkLogs`;
}

function makeLogId(): string {
  return `flog-${generateClientTxId().slice(0, 16)}`;
}

function makeLogPayload(params: {
  schoolId: string;
  familyId: string;
  familyCode: string;
  studentId: string;
  studentName: string;
  action: FamilyLinkAction;
  previousValue: string;
  newValue: string;
  reason: string;
  actor: MutabaahActorContext;
}) {
  return {
    schoolId: params.schoolId,
    familyId: params.familyId,
    familyCode: params.familyCode,
    studentId: params.studentId,
    studentName: params.studentName.trim().slice(0, 150),
    action: params.action,
    previousValue: params.previousValue.trim().slice(0, 400),
    newValue: params.newValue.trim().slice(0, 400),
    reason: params.reason.trim().slice(0, 250),
    actorUid: params.actor.actorUid,
    actorName: params.actor.actorName.trim().slice(0, 120) || 'Admin',
    actorRole: params.actor.actorRole,
    createdAt: serverTimestamp(),
  };
}

export async function listFamilyAccounts(schoolId: string): Promise<FamilyAccount[]> {
  const path = familyAccountsCol(schoolId);
  try {
    const q = query(collection(db, path), where('schoolId', '==', schoolId), limit(500));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyAccount, 'id'>) }))
      .sort((a, b) => a.familyCode.localeCompare(b.familyCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listFamilyLinks(schoolId: string): Promise<FamilyLink[]> {
  const path = familyLinksCol(schoolId);
  try {
    const q = query(collection(db, path), where('schoolId', '==', schoolId), limit(1000));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyLink, 'id'>) }))
      .sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.studentName.localeCompare(b.studentName);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listFamilyLinkLogs(
  schoolId: string,
  maxItems = 300
): Promise<FamilyLinkLog[]> {
  const path = familyLinkLogsCol(schoolId);
  try {
    const q = query(
      collection(db, path),
      where('schoolId', '==', schoolId),
      limit(Math.max(1, Math.min(500, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyLinkLog, 'id'>) }))
      .sort((a, b) => (toMillis(b.createdAt) || 0) - (toMillis(a.createdAt) || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFamilyAccountWithChildren(params: {
  schoolId: string;
  familyCode: string;
  guardianName: string;
  contactPhone: string;
  linkedGoogleEmail?: string;
  notes: string;
  relationshipLabel: string;
  selectedStudents: Student[];
  classes: ClassRoom[];
  actor: MutabaahActorContext;
}): Promise<{ familyId: string; familyCode: string }> {
  const {
    schoolId,
    familyCode,
    guardianName,
    contactPhone,
    linkedGoogleEmail = '',
    notes,
    relationshipLabel,
    selectedStudents,
    classes,
    actor,
  } = params;

  const cleanCode = normalizeFamilyCode(familyCode);
  const familyId = makeFamilyAccountId(cleanCode);
  const famRef = doc(db, familyAccountsCol(schoolId), familyId);
  const docPath = `${familyAccountsCol(schoolId)}/${familyId}`;
  const classById = new Map(classes.map((c) => [c.id, c]));
  const nowIso = new Date().toISOString();

  try {
    const existingSnap = await getDoc(famRef);
    if (existingSnap.exists()) {
      throw new Error(`ID keluarga ${cleanCode} sudah terdaftar.`);
    }

    const uniqueStudents = Array.from(
      new Map(selectedStudents.map((s) => [s.id, s])).values()
    ).slice(0, 10);
    const linkedStudentIds = uniqueStudents.map((s) => s.id);
    const batch = writeBatch(db);

    batch.set(famRef, {
      schoolId,
      familyCode: cleanCode,
      guardianName: guardianName.trim().slice(0, 120),
      contactPhone: contactPhone.trim().slice(0, 30),
      linkedStudentIds,
      linkedAuthUid: '',
      linkedGoogleEmail: normalizeGoogleEmail(linkedGoogleEmail),
      pinStatus: 'not_configured_no_backend',
      pinResetRequestedAtIso: '',
      pinResetRequestedByName: '',
      isActive: true,
      deactivatedAtIso: '',
      deactivatedReason: '',
      notes: notes.trim().slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: actor.actorUid,
      updatedBy: actor.actorUid,
    });

    const createLogRef = doc(db, familyLinkLogsCol(schoolId), makeLogId());
    batch.set(
      createLogRef,
      makeLogPayload({
        schoolId,
        familyId,
        familyCode: cleanCode,
        studentId: '',
        studentName: '',
        action: 'create_account',
        previousValue: '(Belum ada akun)',
        newValue: `${guardianName.trim()} (${uniqueStudents.length} anak)`,
        reason: 'Pembuatan akun keluarga baru oleh admin',
        actor,
      })
    );

    for (const stu of uniqueStudents) {
      const cls = classById.get(stu.currentClassId);
      const linkId = makeFamilyLinkId(familyId, stu.id);
      const linkRef = doc(db, familyLinksCol(schoolId), linkId);
      batch.set(linkRef, {
        schoolId,
        familyId,
        familyCode: cleanCode,
        studentId: stu.id,
        studentName: stu.fullName.trim().slice(0, 150),
        studentPhotoURL: normalizeStudentPhotoUrl(stu.photoURL),
        classId: stu.currentClassId,
        className: (cls?.name || `Kelas ${stu.currentGrade}`).trim().slice(0, 40),
        grade: cls?.grade || stu.currentGrade,
        phase: cls?.phase || (stu.currentGrade <= 2 ? 'A' : stu.currentGrade <= 4 ? 'B' : 'C'),
        relationshipLabel: relationshipLabel.trim().slice(0, 40) || 'Orang Tua / Wali',
        isActive: true,
        linkedAtIso: nowIso,
        unlinkedAtIso: '',
        movedFromFamilyId: '',
        movedToFamilyId: '',
        reason: 'Penautan awal saat pembuatan akun keluarga',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actor.actorUid,
        updatedBy: actor.actorUid,
      });

      const linkLogRef = doc(db, familyLinkLogsCol(schoolId), makeLogId());
      batch.set(
        linkLogRef,
        makeLogPayload({
          schoolId,
          familyId,
          familyCode: cleanCode,
          studentId: stu.id,
          studentName: stu.fullName,
          action: 'link_child',
          previousValue: '(Belum terhubung)',
          newValue: `${cleanCode} · ${relationshipLabel.trim()}`,
          reason: 'Penautan awal anak ke akun keluarga',
          actor,
        })
      );
    }

    await batch.commit();
    return { familyId, familyCode: cleanCode };
  } catch (error) {
    if (error instanceof Error && error.message.includes('sudah terdaftar')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function linkChildToFamily(params: {
  schoolId: string;
  family: FamilyAccount;
  student: Student;
  classRoom: ClassRoom | null;
  relationshipLabel: string;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const { schoolId, family, student, classRoom, relationshipLabel, reason, actor } = params;
  const cleanReason = reason.trim().slice(0, 250) || 'Penambahan anak ke akun keluarga';
  const docPath = `${familyAccountsCol(schoolId)}/${family.id}`;
  const nowIso = new Date().toISOString();

  if (family.linkedStudentIds.includes(student.id)) {
    throw new Error(`${student.fullName} sudah terhubung pada akun ${family.familyCode}.`);
  }
  if (family.linkedStudentIds.length >= 10) {
    throw new Error('Maksimal 10 peserta didik per akun keluarga.');
  }

  try {
    const linkId = makeFamilyLinkId(family.id, student.id);
    const linkRef = doc(db, familyLinksCol(schoolId), linkId);
    const existingLink = await getDoc(linkRef);
    const batch = writeBatch(db);

    const nextIds = Array.from(new Set([...family.linkedStudentIds, student.id])).slice(0, 10);
    batch.update(doc(db, familyAccountsCol(schoolId), family.id), {
      linkedStudentIds: nextIds,
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });

    const linkFields = {
      studentName: student.fullName.trim().slice(0, 150),
      studentPhotoURL: normalizeStudentPhotoUrl(student.photoURL),
      classId: student.currentClassId,
      className: (classRoom?.name || `Kelas ${student.currentGrade}`).trim().slice(0, 40),
      grade: classRoom?.grade || student.currentGrade,
      phase:
        classRoom?.phase ||
        (student.currentGrade <= 2 ? 'A' : student.currentGrade <= 4 ? 'B' : 'C'),
      relationshipLabel: relationshipLabel.trim().slice(0, 40) || 'Orang Tua / Wali',
      isActive: true,
      linkedAtIso: nowIso,
      unlinkedAtIso: '',
      movedToFamilyId: '',
      reason: cleanReason,
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    };

    if (existingLink.exists()) {
      batch.update(linkRef, linkFields);
    } else {
      batch.set(linkRef, {
        schoolId,
        familyId: family.id,
        familyCode: family.familyCode,
        studentId: student.id,
        movedFromFamilyId: '',
        ...linkFields,
        createdAt: serverTimestamp(),
        createdBy: actor.actorUid,
      });
    }

    batch.set(
      doc(db, familyLinkLogsCol(schoolId), makeLogId()),
      makeLogPayload({
        schoolId,
        familyId: family.id,
        familyCode: family.familyCode,
        studentId: student.id,
        studentName: student.fullName,
        action: 'link_child',
        previousValue: existingLink.exists() ? 'Pernah dilepas' : '(Belum terhubung)',
        newValue: `${family.familyCode} · ${linkFields.relationshipLabel}`,
        reason: cleanReason,
        actor,
      })
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function unlinkChildFromFamily(params: {
  schoolId: string;
  family: FamilyAccount;
  link: FamilyLink;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const { schoolId, family, link, reason, actor } = params;
  const cleanReason = reason.trim().slice(0, 250);
  if (cleanReason.length < 5) {
    throw new Error('Tuliskan alasan pelepasan hubungan anak minimal 5 karakter.');
  }
  const docPath = `${familyLinksCol(schoolId)}/${link.id}`;
  const nowIso = new Date().toISOString();

  try {
    const batch = writeBatch(db);
    const nextIds = family.linkedStudentIds.filter((id) => id !== link.studentId);

    batch.update(doc(db, familyAccountsCol(schoolId), family.id), {
      linkedStudentIds: nextIds,
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });

    batch.update(doc(db, familyLinksCol(schoolId), link.id), {
      isActive: false,
      unlinkedAtIso: nowIso,
      reason: cleanReason,
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });

    batch.set(
      doc(db, familyLinkLogsCol(schoolId), makeLogId()),
      makeLogPayload({
        schoolId,
        familyId: family.id,
        familyCode: family.familyCode,
        studentId: link.studentId,
        studentName: link.studentName,
        action: 'unlink_child',
        previousValue: `Terhubung ke ${family.familyCode}`,
        newValue: 'Dilepas (Riwayat tetap tersimpan)',
        reason: cleanReason,
        actor,
      })
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function transferChildBetweenFamilies(params: {
  schoolId: string;
  sourceFamily: FamilyAccount;
  targetFamily: FamilyAccount;
  sourceLink: FamilyLink;
  relationshipLabel: string;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const {
    schoolId,
    sourceFamily,
    targetFamily,
    sourceLink,
    relationshipLabel,
    reason,
    actor,
  } = params;
  const cleanReason = reason.trim().slice(0, 250);
  if (cleanReason.length < 5) {
    throw new Error('Alasan pemindahan wali wajib minimal 5 karakter.');
  }
  const docPath = `${familyLinksCol(schoolId)}/${sourceLink.id}`;
  const nowIso = new Date().toISOString();

  try {
    const newLinkId = makeFamilyLinkId(targetFamily.id, sourceLink.studentId);
    const newLinkRef = doc(db, familyLinksCol(schoolId), newLinkId);
    const existingDest = await getDoc(newLinkRef);
    const batch = writeBatch(db);

    batch.update(doc(db, familyAccountsCol(schoolId), sourceFamily.id), {
      linkedStudentIds: sourceFamily.linkedStudentIds.filter(
        (id) => id !== sourceLink.studentId
      ),
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });

    batch.update(doc(db, familyAccountsCol(schoolId), targetFamily.id), {
      linkedStudentIds: Array.from(
        new Set([...targetFamily.linkedStudentIds, sourceLink.studentId])
      ).slice(0, 10),
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });

    batch.update(doc(db, familyLinksCol(schoolId), sourceLink.id), {
      isActive: false,
      unlinkedAtIso: nowIso,
      movedToFamilyId: targetFamily.id,
      reason: cleanReason,
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });

    const destFields = {
      studentName: sourceLink.studentName,
      studentPhotoURL: normalizeStudentPhotoUrl(sourceLink.studentPhotoURL),
      classId: sourceLink.classId,
      className: sourceLink.className,
      grade: sourceLink.grade,
      phase: sourceLink.phase,
      relationshipLabel:
        relationshipLabel.trim().slice(0, 40) || sourceLink.relationshipLabel,
      isActive: true,
      linkedAtIso: nowIso,
      unlinkedAtIso: '',
      movedFromFamilyId: sourceFamily.id,
      movedToFamilyId: '',
      reason: cleanReason,
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    };

    if (existingDest.exists()) {
      batch.update(newLinkRef, destFields);
    } else {
      batch.set(newLinkRef, {
        schoolId,
        familyId: targetFamily.id,
        familyCode: targetFamily.familyCode,
        studentId: sourceLink.studentId,
        ...destFields,
        createdAt: serverTimestamp(),
        createdBy: actor.actorUid,
      });
    }

    // Audit log on source family
    batch.set(
      doc(db, familyLinkLogsCol(schoolId), makeLogId()),
      makeLogPayload({
        schoolId,
        familyId: sourceFamily.id,
        familyCode: sourceFamily.familyCode,
        studentId: sourceLink.studentId,
        studentName: sourceLink.studentName,
        action: 'transfer_child',
        previousValue: `${sourceFamily.familyCode} (${sourceFamily.guardianName})`,
        newValue: `${targetFamily.familyCode} (${targetFamily.guardianName})`,
        reason: cleanReason,
        actor,
      })
    );

    // Audit log on destination family
    batch.set(
      doc(db, familyLinkLogsCol(schoolId), makeLogId()),
      makeLogPayload({
        schoolId,
        familyId: targetFamily.id,
        familyCode: targetFamily.familyCode,
        studentId: sourceLink.studentId,
        studentName: sourceLink.studentName,
        action: 'transfer_child',
        previousValue: `${sourceFamily.familyCode} (${sourceFamily.guardianName})`,
        newValue: `${targetFamily.familyCode} (${targetFamily.guardianName})`,
        reason: cleanReason,
        actor,
      })
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function setFamilyAccountActiveState(params: {
  schoolId: string;
  family: FamilyAccount;
  isActive: boolean;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const { schoolId, family, isActive, reason, actor } = params;
  const cleanReason = reason.trim().slice(0, 250);
  if (cleanReason.length < 5) {
    throw new Error('Alasan perubahan status akun wajib minimal 5 karakter.');
  }
  const docPath = `${familyAccountsCol(schoolId)}/${family.id}`;
  const nowIso = new Date().toISOString();

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, familyAccountsCol(schoolId), family.id), {
      isActive,
      deactivatedAtIso: isActive ? '' : nowIso,
      deactivatedReason: isActive ? '' : cleanReason,
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });
    batch.set(
      doc(db, familyLinkLogsCol(schoolId), makeLogId()),
      makeLogPayload({
        schoolId,
        familyId: family.id,
        familyCode: family.familyCode,
        studentId: '',
        studentName: '',
        action: isActive ? 'reactivate_account' : 'deactivate_account',
        previousValue: family.isActive ? 'Aktif' : 'Nonaktif',
        newValue: isActive ? 'Aktif' : 'Nonaktif',
        reason: cleanReason,
        actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

/**
 * Safe PIN reset request flow on Starter Tier:
 * Records the reset request and audit trail WITHOUT generating or storing any plaintext PIN
 * or client-side PIN hash in Firestore. Actual PIN issuance requires a trusted backend server.
 */
export async function requestFamilyPinReset(params: {
  schoolId: string;
  family: FamilyAccount;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const { schoolId, family, reason, actor } = params;
  const cleanReason =
    reason.trim().slice(0, 250) || 'Permintaan reset PIN oleh admin sekolah';
  const docPath = `${familyAccountsCol(schoolId)}/${family.id}`;
  const nowIso = new Date().toISOString();

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, familyAccountsCol(schoolId), family.id), {
      pinStatus: 'reset_requested',
      pinResetRequestedAtIso: nowIso,
      pinResetRequestedByName: actor.actorName.trim().slice(0, 120) || 'Admin',
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });
    batch.set(
      doc(db, familyLinkLogsCol(schoolId), makeLogId()),
      makeLogPayload({
        schoolId,
        familyId: family.id,
        familyCode: family.familyCode,
        studentId: '',
        studentName: '',
        action: 'request_pin_reset',
        previousValue: family.pinStatus,
        newValue: 'reset_requested (menunggu backend server)',
        reason: cleanReason,
        actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

/**
 * Links, updates, or clears the verified Google email for a family account (Google Sign-In Portal).
 * Resets linkedAuthUid whenever the email changes so the new Google account binds safely on first login.
 */
export async function updateFamilyGoogleEmail(params: {
  schoolId: string;
  family: FamilyAccount;
  linkedGoogleEmail: string;
  reason: string;
  actor: MutabaahActorContext;
}): Promise<void> {
  const { schoolId, family, linkedGoogleEmail, reason, actor } = params;
  const cleanEmail = normalizeGoogleEmail(linkedGoogleEmail);
  if (cleanEmail && !isValidGoogleEmail(cleanEmail)) {
    throw new Error('Format email Google wali tidak valid.');
  }
  const prevEmail = normalizeGoogleEmail(family.linkedGoogleEmail || '');
  const cleanReason =
    reason.trim().slice(0, 250) ||
    (!cleanEmail
      ? 'Melepas tautan email Google wali'
      : prevEmail && cleanEmail !== prevEmail
        ? 'Mengganti email Google untuk login Portal Orang Tua'
        : 'Menautkan email Google untuk login Portal Orang Tua');
  const docPath = `${familyAccountsCol(schoolId)}/${family.id}`;
  const emailChanged = cleanEmail !== prevEmail;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, familyAccountsCol(schoolId), family.id), {
      linkedGoogleEmail: cleanEmail,
      linkedAuthUid: emailChanged ? '' : family.linkedAuthUid || '',
      updatedAt: serverTimestamp(),
      updatedBy: actor.actorUid,
    });
    batch.set(
      doc(db, familyLinkLogsCol(schoolId), makeLogId()),
      makeLogPayload({
        schoolId,
        familyId: family.id,
        familyCode: family.familyCode,
        studentId: '',
        studentName: '',
        action: 'link_google_email',
        previousValue: prevEmail || '(Belum ditautkan)',
        newValue: cleanEmail || '(Tautan email dilepas)',
        reason: cleanReason,
        actor,
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}
