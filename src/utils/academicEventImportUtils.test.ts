import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAcademicEventImportPreview,
  extractYearRangeFromLabel,
  isValidCalendarIsoDate,
  normalizeAffectsTeaching,
  normalizeEventCategory,
  normalizeExcelDateToIso,
  normalizeSemester,
} from './academicEventImportUtils.ts';
import type { AcademicEvent } from '../types/index.ts';

test('normalizeExcelDateToIso parses ISO, DD/MM/YYYY, DD-MM-YYYY, Indonesian month, and Excel serial dates', () => {
  assert.equal(normalizeExcelDateToIso('2026-07-13'), '2026-07-13');
  assert.equal(normalizeExcelDateToIso('2026/7/5'), '2026-07-05');
  assert.equal(normalizeExcelDateToIso('13/07/2026'), '2026-07-13');
  assert.equal(normalizeExcelDateToIso('5-8-2026'), '2026-08-05');
  assert.equal(normalizeExcelDateToIso('17 Agustus 2026'), '2026-08-17');
  assert.equal(normalizeExcelDateToIso('25 Agt 2026'), '2026-08-25');

  // Excel serial 46216 === 2026-07-13 (UTC days from 1899-12-30)
  const serial2026_07_13 =
    (Date.UTC(2026, 6, 13) - Date.UTC(1899, 11, 30)) / 86_400_000;
  assert.equal(normalizeExcelDateToIso(serial2026_07_13), '2026-07-13');
  assert.equal(normalizeExcelDateToIso(String(serial2026_07_13)), '2026-07-13');

  // Invalid calendar dates rejected
  assert.equal(normalizeExcelDateToIso('2026-02-30'), '');
  assert.equal(normalizeExcelDateToIso('31/04/2026'), '');
  assert.equal(normalizeExcelDateToIso('not-a-date'), '');
  assert.equal(normalizeExcelDateToIso(60), ''); // Excel 1900 bug day
  assert.equal(isValidCalendarIsoDate('2026-02-28'), true);
  assert.equal(isValidCalendarIsoDate('2026-02-29'), false);
  assert.equal(isValidCalendarIsoDate('2028-02-29'), true);
});

test('normalizeEventCategory, normalizeSemester, and normalizeAffectsTeaching map labels and synonyms', () => {
  assert.equal(normalizeEventCategory('efektif'), 'efektif');
  assert.equal(normalizeEventCategory('Hari Efektif'), 'efektif');
  assert.equal(normalizeEventCategory('Asesmen / Ujian'), 'asesmen');
  assert.equal(normalizeEventCategory('Pelaksanaan STS Ganjil'), 'asesmen');
  assert.equal(normalizeEventCategory('Libur Nasional'), 'libur');
  assert.equal(normalizeEventCategory('Peringatan Maulid Nabi'), 'keagamaan');
  assert.equal(normalizeEventCategory('Pembagian Rapor'), 'rapor');
  assert.equal(normalizeEventCategory('Kegiatan Sekolah'), 'kegiatan');
  assert.equal(normalizeEventCategory('MPLS Kelas I'), 'kegiatan');
  assert.equal(normalizeEventCategory('Kategori Tidak Jelas'), null);

  assert.equal(normalizeSemester('', 'genap'), 'genap');
  assert.equal(normalizeSemester('Ganjil', 'genap'), 'ganjil');
  assert.equal(normalizeSemester('Gasal', 'genap'), 'ganjil');
  assert.equal(normalizeSemester('2', 'ganjil'), 'genap');
  assert.equal(normalizeSemester('Semester 1', 'genap'), 'ganjil');
  assert.equal(normalizeSemester('Triwulan', 'ganjil'), null);

  assert.deepEqual(normalizeAffectsTeaching('', 'libur'), { value: true, invalid: false });
  assert.deepEqual(normalizeAffectsTeaching('', 'efektif'), { value: false, invalid: false });
  assert.deepEqual(normalizeAffectsTeaching('Ya', 'kegiatan'), { value: true, invalid: false });
  assert.deepEqual(normalizeAffectsTeaching('Tidak', 'libur'), { value: false, invalid: false });
  assert.deepEqual(normalizeAffectsTeaching('1', 'efektif'), { value: true, invalid: false });
  assert.deepEqual(normalizeAffectsTeaching(false, 'asesmen'), { value: false, invalid: false });
  assert.equal(normalizeAffectsTeaching('mungkin', 'efektif').invalid, true);
});

test('buildAcademicEventImportPreview validates rows, handles defaults, and detects DB/in-file duplicates', () => {
  const existing: AcademicEvent[] = [
    {
      id: 'ev-existing-1',
      schoolId: 'sdn-3-genteng-wetan',
      academicYearId: 'ta-2026-2027',
      title: 'Libur Awal Ramadan',
      category: 'libur',
      semester: 'genap',
      startDate: '2027-02-08',
      endDate: '2027-02-10',
      affectsTeaching: true,
      notes: 'Lama',
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];

  const rawRows = [
    // Valid single-day event using blank endDate & alias headers
    {
      Semester: 'Ganjil',
      Kategori: 'Kegiatan Keagamaan',
      'Agenda / Kegiatan': 'Peringatan Maulid Nabi',
      'Tanggal Mulai': '25/08/2026',
      'Tanggal Selesai': '',
      'Kurangi Jam Efektif': 'Tidak',
      Catatan: 'Dilaksanakan di halaman sekolah',
    },
    // Blank row should be skipped silently
    {
      Semester: '',
      Kategori: '',
      'Agenda / Kegiatan': '',
      'Tanggal Mulai': '',
      'Tanggal Selesai': '',
      'Kurangi Jam Efektif': '',
      Catatan: '',
    },
    // Duplicate inside the uploaded file
    {
      Semester: 'ganjil',
      Kategori: 'keagamaan',
      'Agenda / Kegiatan': '  peringatan   maulid nabi ',
      'Tanggal Mulai': '2026-08-25',
      'Tanggal Selesai': '2026-08-25',
      'Kurangi Jam Efektif': 'Tidak',
      Catatan: '',
    },
    // Duplicate against database
    {
      Semester: 'Genap',
      Kategori: 'Hari Libur',
      'Agenda / Kegiatan': 'Libur Awal Ramadan',
      'Tanggal Mulai': '2027-02-08',
      'Tanggal Selesai': '2027-02-10',
      'Kurangi Jam Efektif': 'Ya',
      Catatan: 'Pembaruan catatan',
    },
    // Error: title too short, bad date order, unknown category, notes > 400 chars
    {
      Semester: 'Ganjil',
      Kategori: 'TidakAda',
      'Agenda / Kegiatan': 'AB',
      'Tanggal Mulai': '2026-10-10',
      'Tanggal Selesai': '2026-10-05',
      'Kurangi Jam Efektif': 'Ya',
      Catatan: 'x'.repeat(405),
    },
    // Error: invalid calendar date
    {
      Semester: 'Genap',
      Kategori: 'Hari Efektif',
      'Agenda / Kegiatan': 'Cek Tanggal Salah',
      'Tanggal Mulai': '2026-02-30',
      'Tanggal Selesai': '2026-02-30',
      'Kurangi Jam Efektif': 'Tidak',
      Catatan: '',
    },
  ];

  const result = buildAcademicEventImportPreview(rawRows, existing, 'ganjil');

  assert.equal(result.summary.total, 5);
  assert.equal(result.summary.valid, 1);
  assert.equal(result.summary.duplicateFile, 1);
  assert.equal(result.summary.duplicateDb, 1);
  assert.equal(result.summary.error, 2);

  // Row 2 (index 0): valid single-day event
  assert.equal(result.rows[0].rowNumber, 2);
  assert.equal(result.rows[0].status, 'valid');
  assert.equal(result.rows[0].input.startDate, '2026-08-25');
  assert.equal(result.rows[0].input.endDate, '2026-08-25');
  assert.equal(result.rows[0].durationDays, 1);

  // Row 4 (index 1 after blank skipped): in-file duplicate
  assert.equal(result.rows[1].rowNumber, 4);
  assert.equal(result.rows[1].status, 'duplicate');
  assert.equal(result.rows[1].duplicateSource, 'file');

  // Row 5 (index 2): database duplicate links existingEventId
  assert.equal(result.rows[2].rowNumber, 5);
  assert.equal(result.rows[2].status, 'duplicate');
  assert.equal(result.rows[2].duplicateSource, 'database');
  assert.equal(result.rows[2].existingEventId, 'ev-existing-1');

  // Row 6 (index 3): multiple validation errors
  assert.equal(result.rows[3].rowNumber, 6);
  assert.equal(result.rows[3].status, 'error');
  assert.ok(result.rows[3].messages.length >= 4);

  // Row 7 (index 4): invalid calendar date error
  assert.equal(result.rows[4].rowNumber, 7);
  assert.equal(result.rows[4].status, 'error');
  assert.ok(result.rows[4].messages.some((m) => m.includes('2026-02-30')));
});

test('extractYearRangeFromLabel parses TA format and handles fallback', () => {
  assert.deepEqual(extractYearRangeFromLabel('2026/2027'), {
    startYear: 2026,
    endYear: 2027,
  });
  const fallback = extractYearRangeFromLabel('TA Aktif');
  assert.equal(fallback.endYear, fallback.startYear + 1);
});
