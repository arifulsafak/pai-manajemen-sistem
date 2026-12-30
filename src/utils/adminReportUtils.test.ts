import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBackupPayload,
  computeAdminChecklist,
  computeJournalReportTotals,
  filterAuditLogs,
  parseAndValidateBackup,
  validateDocumentArchiveForm,
} from './adminReportUtils';
import type { AuditLog } from '../types';

test('validateDocumentArchiveForm enforces safe HTTP(S) URLs and required metadata', () => {
  const badUrl = validateDocumentArchiveForm({
    title: 'Modul Ajar Kelas 1',
    category: 'modul_ajar',
    semester: 'ganjil',
    gradeScope: 'Kelas I',
    documentNumber: '001/MA/2025',
    documentDate: '2025-07-15',
    storageType: 'external_link',
    fileUrl: 'javascript:alert(1)',
    fileFormat: 'PDF',
    status: 'aktif',
    notes: '',
  });
  assert.equal(badUrl.valid, false);
  assert.ok(badUrl.errors.fileUrl);

  const missingUrl = validateDocumentArchiveForm({
    title: 'SK Pembagian Tugas',
    category: 'surat_sk',
    semester: 'tahunan',
    gradeScope: 'Semua Kelas',
    documentNumber: '',
    documentDate: '',
    storageType: 'external_link',
    fileUrl: '',
    fileFormat: 'PDF',
    status: 'aktif',
    notes: '',
  });
  assert.equal(missingUrl.valid, false);
  assert.ok(missingUrl.errors.fileUrl);

  const validPhysical = validateDocumentArchiveForm({
    title: 'Arsip Jurnal Fisik Semester Ganjil',
    category: 'jurnal',
    semester: 'ganjil',
    gradeScope: 'Kelas I-VI',
    documentNumber: '012/JRN/2025',
    documentDate: '2025-12-10',
    storageType: 'physical_archive',
    fileUrl: '',
    fileFormat: 'PDF',
    status: 'arsip',
    notes: 'Tersimpan di lemari arsip ruang guru.',
  });
  assert.equal(validPhysical.valid, true);
});

test('computeJournalReportTotals aggregates JP and attendance rate accurately', () => {
  const totals = computeJournalReportTotals([
    {
      id: 'j1',
      date: '2025-07-20',
      classId: 'kelas-1',
      className: 'Kelas I',
      grade: 1,
      semester: 'ganjil',
      jpCount: 4,
      materialTitle: 'Huruf Hijaiyah',
      method: 'Ceramah & Praktik',
      attendanceSummary: { hadir: 18, sakit: 1, izin: 1, alpha: 0, total: 20 },
    },
    {
      id: 'j2',
      date: '2025-07-27',
      classId: 'kelas-1',
      className: 'Kelas I',
      grade: 1,
      semester: 'ganjil',
      jpCount: 4,
      materialTitle: 'Rukun Islam',
      method: 'Diskusi',
      attendanceSummary: { hadir: 20, sakit: 0, izin: 0, alpha: 0, total: 20 },
    },
  ]);

  assert.equal(totals.sessions, 2);
  assert.equal(totals.totalJp, 8);
  assert.equal(totals.hadir, 38);
  assert.equal(totals.sakit, 1);
  assert.equal(totals.izin, 1);
  assert.equal(totals.alpha, 0);
  assert.equal(totals.attendanceRate, 95);
});

test('computeAdminChecklist evaluates live module completion accurately', () => {
  const checklist = computeAdminChecklist({
    classes: [{ id: 'k1', schoolId: 's', grade: 1, name: 'Kelas I', phase: 'A', isActive: true, createdBy: 'u', updatedBy: 'u' }],
    students: [{ id: 'st1', schoolId: 's', fullName: 'Ahmad', nis: '1', nisn: '1234567890', gender: 'L', birthPlace: '', birthDate: '', currentClassId: 'k1', currentGrade: 1, isActive: true, status: 'active', createdBy: 'u', updatedBy: 'u' }],
    curriculumItems: [],
    learningObjectives: [],
    learningPlans: [],
    academicEvents: [],
    schedules: [],
    lessonModules: [],
    journals: [],
    assessments: [],
    scores: [],
    tahfidzTargets: [],
    tahfidzRecords: [],
    documents: [],
    tasks: [],
  });
  assert.equal(checklist.length, 10);
  assert.equal(checklist.find((i) => i.id === 'classes-students')?.completed, true);
  assert.equal(checklist.find((i) => i.id === 'journals')?.completed, false);
});

test('filterAuditLogs filters by search query, entityType, and role', () => {
  const logs: AuditLog[] = [
    {
      id: 'l1',
      schoolId: 's',
      actorUid: 'u1',
      actorName: 'Pak Ariful',
      actorRole: 'admin',
      action: 'UPDATE_SCHOOL',
      entityType: 'school',
      entityId: 's',
      summary: 'Memperbarui identitas SDN 3 Genteng Wetan',
    },
    {
      id: 'l2',
      schoolId: 's',
      actorUid: 'u2',
      actorName: 'Bu Siti',
      actorRole: 'guru',
      action: 'CREATE_TAHFIDZ',
      entityType: 'tahfidzRecord',
      entityId: 't1',
      summary: 'Mencatat setoran Al-Fatihah 1-7',
    },
  ];
  assert.equal(filterAuditLogs(logs, { search: 'fatihah', entityType: 'all', role: 'all' }).length, 1);
  assert.equal(filterAuditLogs(logs, { search: '', entityType: 'school', role: 'admin' }).length, 1);
  assert.equal(filterAuditLogs(logs, { search: '', entityType: 'school', role: 'guru' }).length, 0);
});

test('buildBackupPayload and parseAndValidateBackup round-trip and reject invalid payloads', () => {
  const payload = buildBackupPayload({
    schoolId: 'sdn-3-genteng-wetan',
    schoolName: 'SDN 3 Genteng Wetan',
    exportedBy: 'arifulsafak@gmail.com',
    collections: {
      classes: [{ id: 'kelas-1', name: 'Kelas I', grade: 1 }],
      students: [{ id: 'stu-1', fullName: 'Budi Santoso' }],
    },
  });

  assert.equal(payload.totalRecords, 2);
  assert.equal(payload.counts.classes, 1);
  assert.equal(payload.counts.students, 1);

  const ok = parseAndValidateBackup(JSON.stringify(payload), 'sdn-3-genteng-wetan');
  assert.equal(ok.valid, true);
  assert.equal(ok.payload?.totalRecords, 2);

  const badApp = parseAndValidateBackup(
    JSON.stringify({ app: 'other-app', schemaVersion: 1, schoolId: 'sdn-3-genteng-wetan', collections: {} }),
    'sdn-3-genteng-wetan'
  );
  assert.equal(badApp.valid, false);

  const badId = parseAndValidateBackup(
    JSON.stringify({
      app: 'pai-management-system',
      schemaVersion: 1,
      schoolId: 'sdn-3-genteng-wetan',
      collections: { students: [{ id: '../../evil' }] },
    }),
    'sdn-3-genteng-wetan'
  );
  assert.equal(badId.valid, false);
});
