export const STUDENT_PHOTO_MAX_URL_LENGTH = 500;
export const STUDENT_PHOTO_MAX_RAW_BYTES = 10 * 1024 * 1024; // 10 MB sebelum kompresi
export const STUDENT_PHOTO_MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // Batas storage.rules = 2 MB
export const STUDENT_PHOTO_MAX_DIMENSION = 512;

export const ALLOWED_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedPhotoMimeType = (typeof ALLOWED_PHOTO_MIME_TYPES)[number];

export interface PhotoValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Memastikan URL foto siswa aman (hanya kosong atau http/https <= 500 karakter).
 * Menolak skema data:, javascript:, vbscript:, atau URL terlalu panjang.
 */
export function isSafeStudentPhotoUrl(url: string | null | undefined): boolean {
  const clean = (url || '').trim();
  if (!clean) return true;
  if (clean.length > STUDENT_PHOTO_MAX_URL_LENGTH) return false;
  return /^https?:\/\/.+/i.test(clean);
}

/**
 * Mengembalikan URL foto siswa yang sudah dipangkas & tervalidasi, atau '' jika tidak valid.
 */
export function normalizeStudentPhotoUrl(url: string | null | undefined): string {
  const clean = (url || '').trim();
  if (!clean || !isSafeStudentPhotoUrl(clean)) return '';
  return clean;
}

/**
 * Menghasilkan 1-2 huruf inisial nama siswa untuk avatar fallback.
 */
export function getStudentInitials(fullName: string | null | undefined): string {
  const parts = (fullName || '')
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Memvalidasi file foto sebelum proses kompresi dan unggah ke Firebase Storage.
 */
export function validateStudentPhotoFile(
  file: Pick<File, 'type' | 'size' | 'name'> | null | undefined
): PhotoValidationResult {
  if (!file) {
    return { valid: false, error: 'Pilih file foto terlebih dahulu.' };
  }
  if (!ALLOWED_PHOTO_MIME_TYPES.includes(file.type as AllowedPhotoMimeType)) {
    return {
      valid: false,
      error: 'Format foto harus JPG, PNG, atau WebP.',
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'File foto kosong atau rusak.' };
  }
  if (file.size > STUDENT_PHOTO_MAX_RAW_BYTES) {
    return {
      valid: false,
      error: 'Ukuran file foto terlalu besar (maksimal 10 MB sebelum kompresi).',
    };
  }
  return { valid: true };
}

/**
 * Membangun path aman di Firebase Storage sesuai storage.rules:
 * /schools/{schoolId}/media/{fileName}
 */
export function makeStudentPhotoStoragePath(
  schoolId: string,
  studentId: string,
  extension: 'jpg' | 'webp' | 'png' = 'webp',
  timestampMs: number = Date.now()
): string {
  const safeSchool = schoolId.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  const safeStudent = studentId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'siswa';
  const ts = Math.max(0, Math.floor(timestampMs));
  return `schools/${safeSchool}/media/student-${safeStudent}-${ts}.${extension}`;
}

export interface CompressedStudentPhoto {
  blob: Blob;
  contentType: 'image/webp' | 'image/jpeg';
  extension: 'webp' | 'jpg';
}

/**
 * Mengompres dan memotong foto menjadi persegi terpusat (maks 512x512 px)
 * di browser menggunakan HTML Canvas agar hemat ruang dan selalu di bawah 2 MB.
 */
export async function compressStudentPhoto(
  file: File,
  maxDimension: number = STUDENT_PHOTO_MAX_DIMENSION
): Promise<CompressedStudentPhoto> {
  const check = validateStudentPhotoFile(file);
  if (!check.valid) {
    throw new Error(check.error || 'File foto tidak valid.');
  }

  const image = await loadImageFromFile(file);
  const srcW = image.naturalWidth || image.width;
  const srcH = image.naturalHeight || image.height;
  if (!srcW || !srcH) {
    throw new Error('Gagal membaca dimensi gambar.');
  }

  // Potong persegi di tengah agar rasio avatar konsisten dan rapi
  const cropSize = Math.min(srcW, srcH);
  const sx = Math.floor((srcW - cropSize) / 2);
  const sy = Math.floor((srcH - cropSize) / 2);
  const targetSize = Math.min(cropSize, Math.max(128, maxDimension));

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.drawImage(image, sx, sy, cropSize, cropSize, 0, 0, targetSize, targetSize);

  const webpBlob = await canvasToBlob(canvas, 'image/webp', 0.84);
  if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size <= STUDENT_PHOTO_MAX_UPLOAD_BYTES) {
    return { blob: webpBlob, contentType: 'image/webp', extension: 'webp' };
  }

  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.82);
  if (jpegBlob && jpegBlob.size <= STUDENT_PHOTO_MAX_UPLOAD_BYTES) {
    return { blob: jpegBlob, contentType: 'image/jpeg', extension: 'jpg' };
  }

  const smallerJpeg = await canvasToBlob(canvas, 'image/jpeg', 0.6);
  if (smallerJpeg && smallerJpeg.size <= STUDENT_PHOTO_MAX_UPLOAD_BYTES) {
    return { blob: smallerJpeg, contentType: 'image/jpeg', extension: 'jpg' };
  }

  throw new Error('Hasil kompresi foto masih melebihi batas 2 MB. Gunakan foto lain.');
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File gambar tidak dapat dibuka atau rusak.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}
