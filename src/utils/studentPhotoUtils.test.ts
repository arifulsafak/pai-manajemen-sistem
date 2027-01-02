import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  STUDENT_PHOTO_MAX_RAW_BYTES,
  STUDENT_PHOTO_MAX_URL_LENGTH,
  getStudentInitials,
  isSafeStudentPhotoUrl,
  makeStudentPhotoStoragePath,
  normalizeStudentPhotoUrl,
  validateStudentPhotoFile,
} from './studentPhotoUtils';

describe('studentPhotoUtils', () => {
  it('menerima URL http/https aman dan string kosong', () => {
    assert.equal(isSafeStudentPhotoUrl(''), true);
    assert.equal(isSafeStudentPhotoUrl('   '), true);
    assert.equal(isSafeStudentPhotoUrl(undefined), true);
    assert.equal(
      isSafeStudentPhotoUrl(
        'https://firebasestorage.googleapis.com/v0/b/demo/o/schools%2Fsdn%2Fmedia%2Fstudent-1.webp?alt=media&token=abc'
      ),
      true
    );
    assert.equal(isSafeStudentPhotoUrl('http://example.com/foto.jpg'), true);
  });

  it('menolak skema berbahaya data:, javascript:, dan URL terlalu panjang', () => {
    assert.equal(isSafeStudentPhotoUrl('data:image/png;base64,iVBORw0KGgo='), false);
    assert.equal(isSafeStudentPhotoUrl('javascript:alert(1)'), false);
    assert.equal(isSafeStudentPhotoUrl('ftp://example.com/a.jpg'), false);
    const overlong = `https://example.com/${'a'.repeat(STUDENT_PHOTO_MAX_URL_LENGTH)}`;
    assert.equal(isSafeStudentPhotoUrl(overlong), false);
    assert.equal(normalizeStudentPhotoUrl('data:image/png;base64,abc'), '');
  });

  it('menghasilkan inisial nama siswa dengan rapi', () => {
    assert.equal(getStudentInitials('Ahmad Fauzi'), 'AF');
    assert.equal(getStudentInitials('Siti Nur Aisyah'), 'SA');
    assert.equal(getStudentInitials('Budi'), 'BU');
    assert.equal(getStudentInitials('  '), 'S');
  });

  it('memvalidasi tipe MIME dan batas ukuran file foto', () => {
    assert.equal(validateStudentPhotoFile(null).valid, false);
    assert.equal(
      validateStudentPhotoFile({ type: 'image/jpeg', size: 120_000, name: 'a.jpg' }).valid,
      true
    );
    assert.equal(
      validateStudentPhotoFile({ type: 'image/png', size: 500_000, name: 'a.png' }).valid,
      true
    );
    assert.equal(
      validateStudentPhotoFile({ type: 'image/webp', size: 250_000, name: 'a.webp' }).valid,
      true
    );
    assert.equal(
      validateStudentPhotoFile({ type: 'image/gif', size: 50_000, name: 'a.gif' }).valid,
      false
    );
    assert.equal(
      validateStudentPhotoFile({ type: 'application/pdf', size: 50_000, name: 'a.pdf' }).valid,
      false
    );
    assert.equal(
      validateStudentPhotoFile({ type: 'image/jpeg', size: 0, name: 'empty.jpg' }).valid,
      false
    );
    assert.equal(
      validateStudentPhotoFile({
        type: 'image/jpeg',
        size: STUDENT_PHOTO_MAX_RAW_BYTES + 1,
        name: 'huge.jpg',
      }).valid,
      false
    );
  });

  it('membuat path Firebase Storage sesuai pola storage.rules', () => {
    const path = makeStudentPhotoStoragePath(
      'sdn-3-genteng-wetan',
      'stu-abc/123?x',
      'webp',
      1700000000000
    );
    assert.equal(path, 'schools/sdn-3-genteng-wetan/media/student-stu-abc123x-1700000000000.webp');
    assert.match(path, /^schools\/[a-zA-Z0-9_-]+\/media\/[a-zA-Z0-9_.-]+$/);
  });
});
