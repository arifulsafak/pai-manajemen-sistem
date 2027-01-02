import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/errorHandler';
import {
  STUDENT_PHOTO_MAX_URL_LENGTH,
  compressStudentPhoto,
  isSafeStudentPhotoUrl,
  makeStudentPhotoStoragePath,
  normalizeStudentPhotoUrl,
} from '../utils/studentPhotoUtils';

/**
 * Mengompres foto di browser (<= 512x512 px, < 2 MB) lalu mengunggah ke
 * Firebase Storage di bawah /schools/{schoolId}/media/... dan mengembalikan download URL.
 */
export async function uploadStudentPhoto(params: {
  schoolId: string;
  studentId: string;
  file: File;
}): Promise<string> {
  const { schoolId, studentId, file } = params;
  const compressed = await compressStudentPhoto(file);
  const storagePath = makeStudentPhotoStoragePath(
    schoolId,
    studentId,
    compressed.extension
  );
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, compressed.blob, {
    contentType: compressed.contentType,
    cacheControl: 'public, max-age=31536000',
  });

  const downloadUrl = await getDownloadURL(storageRef);
  if (!downloadUrl || !isSafeStudentPhotoUrl(downloadUrl)) {
    throw new Error(
      `URL foto dari server melebihi batas ${STUDENT_PHOTO_MAX_URL_LENGTH} karakter atau tidak valid.`
    );
  }
  return downloadUrl;
}

/**
 * Menyinkronkan photoURL siswa ke seluruh dokumen familyLinks terkait (khusus admin)
 * agar Dashboard Wali dapat menampilkan foto anak tanpa membuka akses ke dokumen students.
 */
export async function syncStudentPhotoToFamilyLinks(params: {
  schoolId: string;
  studentId: string;
  photoURL: string;
  actorUid: string;
}): Promise<number> {
  const { schoolId, studentId, photoURL, actorUid } = params;
  const cleanUrl = normalizeStudentPhotoUrl(photoURL);
  const colPath = `schools/${schoolId}/familyLinks`;

  try {
    // Query satu field schoolId agar tidak membutuhkan composite index tambahan
    const q = query(
      collection(db, colPath),
      where('schoolId', '==', schoolId),
      limit(500)
    );
    const snap = await getDocs(q);
    const matchingDocs = snap.docs.filter(
      (d) => d.data().studentId === studentId && (d.data().studentPhotoURL || '') !== cleanUrl
    );
    if (matchingDocs.length === 0) return 0;

    const batch = writeBatch(db);
    for (const d of matchingDocs) {
      batch.update(d.ref, {
        studentPhotoURL: cleanUrl,
        updatedAt: serverTimestamp(),
        updatedBy: actorUid,
      });
    }
    await batch.commit();
    return matchingDocs.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, colPath);
  }
}

/**
 * Memperbarui students/{studentId}.photoURL dan (jika admin) langsung
 * menyinkronkan studentPhotoURL ke seluruh relasi familyLinks anak tersebut.
 */
export async function updateStudentPhotoAndSyncLinks(params: {
  schoolId: string;
  studentId: string;
  photoURL: string;
  actorUid: string;
  isAdmin: boolean;
}): Promise<{ syncedLinks: number }> {
  const { schoolId, studentId, photoURL, actorUid, isAdmin } = params;
  const cleanUrl = normalizeStudentPhotoUrl(photoURL);
  if (photoURL.trim() && !cleanUrl) {
    throw new Error('URL foto siswa tidak valid atau melebihi 500 karakter.');
  }

  const studentPath = `schools/${schoolId}/students/${studentId}`;
  try {
    await updateDoc(doc(db, `schools/${schoolId}/students`, studentId), {
      photoURL: cleanUrl,
      updatedAt: serverTimestamp(),
      updatedBy: actorUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, studentPath);
  }

  let syncedLinks = 0;
  if (isAdmin) {
    try {
      syncedLinks = await syncStudentPhotoToFamilyLinks({
        schoolId,
        studentId,
        photoURL: cleanUrl,
        actorUid,
      });
    } catch {
      // Tetap lanjut jika aturan Firestore belum dideploy atau gagal sinkron sementara
      syncedLinks = 0;
    }
  }
  return { syncedLinks };
}
