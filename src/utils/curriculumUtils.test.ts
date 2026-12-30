import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCpImportPreviewRows,
  buildTpImportPreviewRows,
  computeJpTotals,
  getSafeHttpUrl,
  isValidOptionalHttpUrl,
  validateCurriculumItemForm,
  validateLearningObjectiveForm,
  validateLearningPlanForm,
  validateMaterialForm,
} from './curriculumUtils.ts';
import type {
  CurriculumItem,
  LearningObjective,
  LearningPlan,
  MaterialItem,
} from '../types/index.ts';

test('URL validator allows empty or http(s) URLs and blocks unsafe schemes', () => {
  assert.equal(isValidOptionalHttpUrl(''), true);
  assert.equal(isValidOptionalHttpUrl('https://kurikulum.kemdikbud.go.id/dokumen'), true);
  assert.equal(isValidOptionalHttpUrl('http://example.com/ref.pdf'), true);
  assert.equal(isValidOptionalHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidOptionalHttpUrl('data:text/html,<h1>x</h1>'), false);
  assert.equal(isValidOptionalHttpUrl('not-a-url'), false);
  assert.equal(getSafeHttpUrl('javascript:void(0)'), null);
  assert.equal(getSafeHttpUrl('https://example.com'), 'https://example.com');
});

test('validateCurriculumItemForm requires official source document and prevents duplicate code per phase', () => {
  const missingSource = validateCurriculumItemForm(
    {
      phase: 'A',
      element: 'Akidah',
      code: 'CP-A-AKD',
      cpText: 'Teks capaian dari dokumen resmi.',
      sourceDocument: '',
      sourceUrl: '',
      notes: '',
    },
    []
  );
  assert.equal(missingSource.valid, false);
  assert.ok(missingSource.errors.sourceDocument);

  const dup = validateCurriculumItemForm(
    {
      phase: 'A',
      element: 'Akidah',
      code: 'cp-a-akd',
      cpText: 'Teks capaian dari dokumen resmi.',
      sourceDocument: 'Dokumen Kurikulum Sekolah',
      sourceUrl: 'javascript:alert(1)',
      notes: '',
    },
    [{ id: '1', phase: 'A', code: 'CP-A-AKD' }]
  );
  assert.equal(dup.valid, false);
  assert.ok(dup.errors.code);
  assert.ok(dup.errors.sourceUrl);

  const ok = validateCurriculumItemForm(
    {
      phase: 'B',
      element: 'Fikih',
      code: 'CP-B-FKH',
      cpText: 'Teks capaian dari dokumen resmi sekolah.',
      sourceDocument: 'Dokumen Kurikulum Operasional',
      sourceUrl: 'https://example.go.id/doc.pdf',
      notes: '',
    },
    [{ id: '1', phase: 'A', code: 'CP-B-FKH' }]
  );
  assert.equal(ok.valid, true);
});

test('validateLearningObjectiveForm, MaterialForm, and LearningPlanForm enforce bounds', () => {
  const badTp = validateLearningObjectiveForm(
    {
      curriculumItemId: '',
      grade: 7,
      code: 'T',
      description: 'Pend',
      atpOrder: 0,
      semester: 'ganjil',
      jpAllocation: 120,
      sourceReference: '',
    },
    []
  );
  assert.equal(badTp.valid, false);
  assert.ok(badTp.errors.curriculumItemId);
  assert.ok(badTp.errors.grade);
  assert.ok(badTp.errors.code);
  assert.ok(badTp.errors.description);
  assert.ok(badTp.errors.atpOrder);
  assert.ok(badTp.errors.jpAllocation);

  const badMat = validateMaterialForm({
    learningObjectiveId: '',
    title: 'A',
    summary: '',
    jpAllocation: -1,
    resourceRef: '',
    resourceUrl: 'ftp://example.com/file',
  });
  assert.equal(badMat.valid, false);
  assert.ok(badMat.errors.learningObjectiveId);
  assert.ok(badMat.errors.title);
  assert.ok(badMat.errors.jpAllocation);
  assert.ok(badMat.errors.resourceUrl);

  const prosemMissingMonth = validateLearningPlanForm({
    planType: 'prosem',
    learningObjectiveId: 'tp-1',
    materialTitle: 'Topik 1',
    jpAllocation: 3,
    month: '',
    weekRange: 'M1',
    notes: '',
  });
  assert.equal(prosemMissingMonth.valid, false);
  assert.ok(prosemMissingMonth.errors.month);

  const protaValid = validateLearningPlanForm({
    planType: 'prota',
    learningObjectiveId: 'tp-1',
    materialTitle: 'Topik 1',
    jpAllocation: 6,
    month: '',
    weekRange: '',
    notes: '',
  });
  assert.equal(protaValid.valid, true);
});

test('computeJpTotals aggregates JP accurately by grade, semester, and element', () => {
  const cps: CurriculumItem[] = [
    {
      id: 'cp1',
      schoolId: 's',
      academicYearId: 'y',
      phase: 'A',
      element: 'Akidah',
      code: 'CP-1',
      cpText: 'Teks CP 1',
      sourceDocument: 'Doc',
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];
  const tps: LearningObjective[] = [
    {
      id: 'tp1',
      schoolId: 's',
      academicYearId: 'y',
      curriculumItemId: 'cp1',
      phase: 'A',
      grade: 1,
      element: 'Akidah',
      code: 'TP-1',
      description: 'Deskripsi TP 1',
      atpOrder: 1,
      semester: 'ganjil',
      jpAllocation: 6,
      createdBy: 'u',
      updatedBy: 'u',
    },
    {
      id: 'tp2',
      schoolId: 's',
      academicYearId: 'y',
      curriculumItemId: 'cp1',
      phase: 'A',
      grade: 2,
      element: 'Akidah',
      code: 'TP-2',
      description: 'Deskripsi TP 2',
      atpOrder: 2,
      semester: 'genap',
      jpAllocation: 9,
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];
  const materials: MaterialItem[] = [
    {
      id: 'm1',
      schoolId: 's',
      academicYearId: 'y',
      learningObjectiveId: 'tp1',
      phase: 'A',
      grade: 1,
      semester: 'ganjil',
      title: 'Materi 1',
      summary: '',
      jpAllocation: 3,
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];
  const plans: LearningPlan[] = [
    {
      id: 'p1',
      schoolId: 's',
      academicYearId: 'y',
      planType: 'prota',
      grade: 1,
      phase: 'A',
      semester: 'ganjil',
      learningObjectiveId: 'tp1',
      materialTitle: 'Materi 1',
      jpAllocation: 6,
      month: '',
      weekRange: '',
      createdBy: 'u',
      updatedBy: 'u',
    },
    {
      id: 'p2',
      schoolId: 's',
      academicYearId: 'y',
      planType: 'prosem',
      grade: 2,
      phase: 'A',
      semester: 'genap',
      learningObjectiveId: 'tp2',
      materialTitle: 'Materi 2',
      jpAllocation: 3,
      month: 'Januari',
      weekRange: 'M1-M2',
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];

  const summary = computeJpTotals(cps, tps, materials, plans);
  assert.equal(summary.totalTpJp, 15);
  assert.equal(summary.totalMaterialJp, 3);
  assert.equal(summary.totalProtaJp, 6);
  assert.equal(summary.totalProsemJp, 3);
  assert.equal(summary.byGrade[1].tpJp, 6);
  assert.equal(summary.byGrade[2].prosemJp, 3);
  assert.equal(summary.bySemester.ganjil.tpJp, 6);
  assert.equal(summary.bySemester.genap.tpJp, 9);
  assert.equal(summary.byElement.Akidah.cpCount, 1);
  assert.equal(summary.byElement.Akidah.tpCount, 2);
  assert.equal(summary.byElement.Akidah.tpJp, 15);
});

test('buildCpImportPreviewRows & buildTpImportPreviewRows catch duplicates and missing links', () => {
  const cpPreview = buildCpImportPreviewRows(
    [
      {
        Fase: 'A',
        'Elemen PAI': 'Akidah',
        'Kode CP': 'CP-A-1',
        'Uraian CP': 'Uraian dari dokumen resmi.',
        'Dokumen Sumber': 'Lampiran Resmi',
        'Tautan Sumber': '',
      },
      {
        Fase: 'A',
        'Elemen PAI': 'Akidah',
        'Kode CP': 'CP-A-1',
        'Uraian CP': 'Duplikat dalam berkas.',
        'Dokumen Sumber': 'Lampiran Resmi',
      },
      {
        Fase: 'Z',
        'Elemen PAI': '',
        'Kode CP': '',
        'Uraian CP': '',
        'Dokumen Sumber': '',
      },
    ],
    []
  );
  assert.equal(cpPreview[0].valid, true);
  assert.equal(cpPreview[1].valid, false);
  assert.match(cpPreview[1].errors[0], /Duplikat/);
  assert.equal(cpPreview[2].valid, false);
  assert.ok(cpPreview[2].errors.length >= 4);

  const cps: CurriculumItem[] = [
    {
      id: 'cp-a-1',
      schoolId: 's',
      academicYearId: 'y',
      phase: 'A',
      element: 'Akidah',
      code: 'CP-A-1',
      cpText: 'Teks CP resmi',
      sourceDocument: 'Doc',
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];
  const tpPreview = buildTpImportPreviewRows(
    [
      {
        'Kode CP': 'CP-A-1',
        Kelas: 'II',
        'Kode TP': 'TP-2-1',
        'Tujuan Pembelajaran': 'Peserta didik memahami materi.',
        'Urutan ATP': '1',
        Semester: 'Ganjil',
        'Alokasi JP': '3',
      },
      {
        'Kode CP': 'CP-TIDAK-ADA',
        Kelas: 'IV',
        'Kode TP': 'TP-4-1',
        'Tujuan Pembelajaran': 'Tidak memiliki CP.',
        'Urutan ATP': '1',
        Semester: 'Genap',
        'Alokasi JP': '3',
      },
    ],
    cps,
    []
  );
  assert.equal(tpPreview[0].valid, true);
  assert.equal(tpPreview[0].matchedCurriculumItemId, 'cp-a-1');
  assert.equal(tpPreview[0].phase, 'A');
  assert.equal(tpPreview[1].valid, false);
  assert.match(tpPreview[1].errors[0], /tidak ditemukan/i);
});
