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
import { BOOTSTRAP_ADMIN_EMAIL, DEFAULT_SCHOOL_ID } from '../utils/constants';
import type { UserProfile, UserRole } from '../types';

const COLLECTION = 'userProfiles';

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `${COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, COLLECTION, uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createInitialUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}): Promise<UserProfile> {
  const isBootstrap = params.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  const role: UserRole = isBootstrap ? 'admin' : 'guru';
  const isActive = isBootstrap;
  const payload: Record<string, unknown> = {
    uid: params.uid,
    email: params.email,
    displayName: params.displayName.trim().slice(0, 120) || params.email.split('@')[0],
    role,
    schoolId: DEFAULT_SCHOOL_ID,
    isActive,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.photoURL && params.photoURL.length <= 500) {
    payload.photoURL = params.photoURL;
  }

  const path = `${COLLECTION}/${params.uid}`;
  try {
    await setDoc(doc(db, COLLECTION, params.uid), payload);
    return {
      uid: params.uid,
      email: params.email,
      displayName: payload.displayName as string,
      role,
      schoolId: DEFAULT_SCHOOL_ID,
      isActive,
      photoURL: params.photoURL,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listSchoolUsers(schoolId: string): Promise<UserProfile[]> {
  try {
    const q = query(
      collection(db, COLLECTION),
      where('schoolId', '==', schoolId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION);
  }
}

export async function updateOwnProfile(
  uid: string,
  updates: { displayName: string; nip?: string }
): Promise<void> {
  const path = `${COLLECTION}/${uid}`;
  const payload: Record<string, unknown> = {
    displayName: updates.displayName.trim().slice(0, 120),
    updatedAt: serverTimestamp(),
  };
  if (updates.nip !== undefined) {
    payload.nip = updates.nip.trim().slice(0, 40);
  }
  try {
    await updateDoc(doc(db, COLLECTION, uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUserAccess(
  targetUid: string,
  updates: { role: UserRole; isActive: boolean; displayName: string; nip?: string }
): Promise<void> {
  const path = `${COLLECTION}/${targetUid}`;
  const payload: Record<string, unknown> = {
    role: updates.role,
    isActive: updates.isActive,
    displayName: updates.displayName.trim().slice(0, 120),
    updatedAt: serverTimestamp(),
  };
  if (updates.nip !== undefined) {
    payload.nip = updates.nip.trim().slice(0, 40);
  }
  try {
    await updateDoc(doc(db, COLLECTION, targetUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
