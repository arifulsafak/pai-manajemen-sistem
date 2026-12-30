import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeScheduleJpSummary,
  countEventDays,
  findScheduleConflicts,
  summarizeCalendarEvents,
  validateAcademicEventForm,
  validateLessonModuleForm,
  validateTeachingScheduleForm,
} from './planningUtils.ts';
import type {
  AcademicEvent,
  LearningObjective,
  LearningPlan,
  LessonModule,
  MaterialItem,
  TeachingSchedule,
} from '../types/index.ts';

test('countEventDays and validateAcademicEventForm enforce date order and duration', () => {
  assert.equal(countEventDays('2026-07-13', '2026-07-15'), 3);
  assert.equal(countEventDays('2026-07-15', '2026-07-13'), 0);

  const bad = validateAcademicEventForm({
    title: 'AS',
    category: 'asesmen',
    semester: 'ganjil',
    startDate: '2026-10-10',
    endDate: '2026-10-05',
    affectsTeaching: true,
    notes: '',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.endDate);

  const ok = validateAcademicEventForm({
    title: 'Asesmen Sumatif Akhir Semester',
    category: 'asesmen',
    semester: 'ganjil',
    startDate: '2026-12-07',
    endDate: '2026-12-12',
    affectsTeaching: true,
    notes: '',
  });
  assert.equal(ok.valid, true);
});

test('findScheduleConflicts detects overlapping slots on same day & semester only', () => {
  const existing: TeachingSchedule[] = [
    {
      id: 's1',
      schoolId: 'sdn',
      academicYearId: 'ta',
      classId: 'kelas-4',
      className: 'Kelas IV',
      grade: 4,
      phase: 'B',
      semester: 'ganjil',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '09:15',
      jpCount: 3,
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];

  // Overlapping on Monday ganjil
  assert.equal(
    findScheduleConflicts(
      { semester: 'ganjil', dayOfWeek: 1, startTime: '09:00', endTime: '10:30' },
      existing
    ).length,
    1
  );
  // Adjacent (back-to-back) is allowed
  assert.equal(
    findScheduleConflicts(
      { semester: 'ganjil', dayOfWeek: 1, startTime: '09:15', endTime: '10:45' },
      existing
    ).length,
    0
  );
  // Different semester is allowed
  assert.equal(
    findScheduleConflicts(
      { semester: 'genap', dayOfWeek: 1, startTime: '07:30', endTime: '09:15' },
      existing
    ).length,
    0
  );
  // Editing the same schedule ignores itself
  assert.equal(
    findScheduleConflicts(
      { semester: 'ganjil', dayOfWeek: 1, startTime: '07:30', endTime: '09:15' },
      existing,
      's1'
    ).length,
    0
  );

  const badValidation = validateTeachingScheduleForm(
    {
      classId: 'kelas-1',
      semester: 'ganjil',
      dayOfWeek: 1,
      startTime: '08:00',
      endTime: '09:00',
      jpCount: 2,
      room: '',
      notes: '',
    },
    existing
  );
  assert.equal(badValidation.valid, false);
  assert.match(badValidation.errors.startTime, /Bentrok/);
});

test('validateLessonModuleForm checks uniqueness, links, bounds, and URL safety', () => {
  const bad = validateLessonModuleForm(
    {
      title: 'A',
      code: 'MA-01',
      curriculumItemId: '',
      learningObjectiveId: '',
      materialId: '',
      classId: '',
      jpAllocation: 0,
      meetingCount: 25,
      status: 'draft',
      learningGoal: '',
      materialSummary: '',
      prerequisites: '',
      mediaResources: '',
      openingActivity: '',
      coreActivity: '',
      closingActivity: '',
      assessmentPlan: '',
      differentiation: '',
      reflection: '',
      deepLearning: '',
      loveCurriculumThemes: [],
      loveCurriculumNotes: '',
      sourceDocument: '',
      sourceUrl: 'javascript:alert(1)',
    },
    [{ id: 'm1', code: 'ma-01' }]
  );
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.code);
  assert.ok(bad.errors.curriculumItemId);
  assert.ok(bad.errors.learningObjectiveId);
  assert.ok(bad.errors.jpAllocation);
  assert.ok(bad.errors.meetingCount);
  assert.ok(bad.errors.sourceUrl);

  const ok = validateLessonModuleForm(
    {
      title: 'Indahnya Saling Menghargai',
      code: 'MA-4.1',
      curriculumItemId: 'cp-b-1',
      learningObjectiveId: 'tp-4-1',
      materialId: '',
      classId: 'kelas-4',
      jpAllocation: 6,
      meetingCount: 2,
      status: 'ready',
      learningGoal: 'Peserta didik memahami sikap saling menghargai.',
      materialSummary: '',
      prerequisites: '',
      mediaResources: '',
      openingActivity: 'Salam dan doa bersama.',
      coreActivity: 'Diskusi kelompok.',
      closingActivity: 'Refleksi dan doa penutup.',
      assessmentPlan: 'Observasi dan tes lisan.',
      differentiation: 'Pengelompokan sesuai kesiapan belajar.',
      reflection: '',
      deepLearning: 'Bermakna dan menggembirakan.',
      loveCurriculumThemes: ['Cinta Diri dan Sesama Manusia'],
      loveCurriculumNotes: 'Membiasakan empati.',
      sourceDocument: 'Buku PAI Kelas IV',
      sourceUrl: 'https://example.go.id/modul',
    },
    []
  );
  assert.equal(ok.valid, true);
});

test('computeScheduleJpSummary and summarizeCalendarEvents aggregate correctly', () => {
  const schedules: TeachingSchedule[] = [
    {
      id: 's1',
      schoolId: 's',
      academicYearId: 'y',
      classId: 'k1',
      className: 'Kelas I',
      grade: 1,
      phase: 'A',
      semester: 'ganjil',
      dayOfWeek: 1,
      startTime: '07:30',
      endTime: '09:15',
      jpCount: 3,
      createdBy: 'u',
      updatedBy: 'u',
    },
    {
      id: 's2',
      schoolId: 's',
      academicYearId: 'y',
      classId: 'k2',
      className: 'Kelas II',
      grade: 2,
      phase: 'A',
      semester: 'genap',
      dayOfWeek: 2,
      startTime: '07:30',
      endTime: '09:15',
      jpCount: 4,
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
      description: 'desc',
      atpOrder: 1,
      semester: 'ganjil',
      jpAllocation: 6,
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];
  const materials: MaterialItem[] = [
    {
      id: 'mat1',
      schoolId: 's',
      academicYearId: 'y',
      learningObjectiveId: 'tp1',
      phase: 'A',
      grade: 1,
      semester: 'ganjil',
      title: 'Mat',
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
      materialTitle: 'Mat',
      jpAllocation: 6,
      month: '',
      weekRange: '',
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];
  const modules: LessonModule[] = [
    {
      id: 'm1',
      schoolId: 's',
      academicYearId: 'y',
      title: 'Mod 1',
      code: 'MA-1',
      curriculumItemId: 'cp1',
      learningObjectiveId: 'tp1',
      grade: 1,
      phase: 'A',
      semester: 'ganjil',
      jpAllocation: 6,
      meetingCount: 2,
      status: 'ready',
      learningGoal: '',
      materialSummary: '',
      prerequisites: '',
      mediaResources: '',
      openingActivity: '',
      coreActivity: '',
      closingActivity: '',
      assessmentPlan: '',
      differentiation: '',
      reflection: '',
      deepLearning: '',
      loveCurriculumThemes: [],
      loveCurriculumNotes: '',
      sourceDocument: '',
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];

  const sumGanjil = computeScheduleJpSummary(schedules, tps, materials, plans, modules, 'ganjil');
  assert.equal(sumGanjil.totalWeeklyJp, 3);
  assert.equal(sumGanjil.byGrade[1].tpJp, 6);
  assert.equal(sumGanjil.byGrade[1].protaJp, 6);
  assert.equal(sumGanjil.byGrade[1].moduleJp, 6);
  assert.equal(sumGanjil.byGrade[1].materialCount, 1);
  assert.equal(sumGanjil.bySemester.genap.weeklyJp, 4);

  const events: AcademicEvent[] = [
    {
      id: 'e1',
      schoolId: 's',
      academicYearId: 'y',
      title: 'Minggu Efektif Awal',
      category: 'efektif',
      semester: 'ganjil',
      startDate: '2026-07-13',
      endDate: '2026-07-18',
      affectsTeaching: false,
      createdBy: 'u',
      updatedBy: 'u',
    },
    {
      id: 'e2',
      schoolId: 's',
      academicYearId: 'y',
      title: 'Libur Semester',
      category: 'libur',
      semester: 'ganjil',
      startDate: '2026-12-21',
      endDate: '2026-12-25',
      affectsTeaching: true,
      createdBy: 'u',
      updatedBy: 'u',
    },
  ];
  const evSummary = summarizeCalendarEvents(events);
  assert.equal(evSummary.totalEvents, 2);
  assert.equal(evSummary.effectiveDays, 6);
  assert.equal(evSummary.nonTeachingDays, 5);
  assert.equal(evSummary.assessmentEvents, 0);
});
