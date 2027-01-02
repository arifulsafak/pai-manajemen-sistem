import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve('firestore.rules');
const rules = fs.readFileSync(rulesPath, 'utf8');

test('rules use rules_version 2 and default-deny catch-all', () => {
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
});

test('all Stage 1 & 2 collections enforce email_verified, strict IDs, and schema helpers', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /function isValidUserProfile\(data\)/);
  assert.match(rules, /function isValidSchool\(data\)/);
  assert.match(rules, /function isValidAcademicYear\(data\)/);
  assert.match(rules, /function isValidAdminTask\(data\)/);
  assert.match(rules, /function isValidAuditLog\(data\)/);
  assert.match(rules, /function isValidClassRoom\(data\)/);
  assert.match(rules, /function isValidStudent\(data\)/);
  assert.match(rules, /function isValidEnrollment\(data\)/);
});

test('no blanket allow list or client-trusted timestamps exist', () => {
  assert.doesNotMatch(rules, /allow\s+read:\s*if\s+isSignedIn\(\)\s*;/);
  assert.doesNotMatch(rules, /allow\s+list:\s*if\s+isSignedIn\(\)\s*;/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
});

test('self-elevation, audit tampering, and hard deletes of student/enrollment history are blocked', () => {
  assert.match(rules, /incoming\(\)\.role == 'guru' && incoming\(\)\.isActive == false/);
  assert.match(rules, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]*allow update:\s*if false;[\s\S]*allow delete:\s*if false;/);
  assert.match(rules, /match \/students\/\{studentId\}[\s\S]*allow delete:\s*if false;/);
  assert.match(rules, /match \/enrollments\/\{enrollmentId\}[\s\S]*allow delete:\s*if false;/);
  assert.match(rules, /match \/classes\/\{classId\}[\s\S]*allow delete:\s*if false;/);
});

test('strict keys hasAll and hasOnly are enforced on create blocks', () => {
  assert.match(rules, /incoming\(\)\.keys\(\)\.hasAll\(/);
  assert.match(rules, /incoming\(\)\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
});

test('Stage 3 curriculum collections enforce schema helpers and safe HTTP(S) URLs', () => {
  assert.match(rules, /function isOptionalHttpUrl\(data, field, maxLen\)/);
  assert.match(rules, /\^https\?:\/\/\.\*/);
  assert.match(rules, /function isValidCurriculumItem\(data\)/);
  assert.match(rules, /function isValidLearningObjective\(data\)/);
  assert.match(rules, /function isValidMaterial\(data\)/);
  assert.match(rules, /function isValidLearningPlan\(data\)/);
  assert.match(rules, /match \/curriculumItems\/\{itemId\}/);
  assert.match(rules, /match \/learningObjectives\/\{tpId\}/);
  assert.match(rules, /match \/materials\/\{materialId\}/);
  assert.match(rules, /match \/learningPlans\/\{planId\}/);
});

test('Stage 4 planning collections enforce schema helpers, time bounds, and safe URLs', () => {
  assert.match(rules, /function isValidAcademicEvent\(data\)/);
  assert.match(rules, /function isValidTeachingSchedule\(data\)/);
  assert.match(rules, /function isValidLessonModule\(data\)/);
  assert.match(rules, /data\.startDate <= data\.endDate/);
  assert.match(rules, /data\.startTime < data\.endTime/);
  assert.match(rules, /data\.loveCurriculumThemes is list && data\.loveCurriculumThemes\.size\(\) <= 10/);
  assert.match(rules, /match \/academicEvents\/\{eventId\}/);
  assert.match(rules, /match \/teachingSchedules\/\{scheduleId\}/);
  assert.match(rules, /match \/lessonModules\/\{moduleId\}/);
});

test('Stage 5 & 6 collections enforce teacher-only academic writes, no score deletes, and immutable scoreHistory', () => {
  assert.match(rules, /function isSchoolTeacher\(schoolId\)/);
  assert.match(rules, /isBootstrappedAdmin\(\) \|\| \(isActiveUser\(\) && profileData\(\)\.role == 'guru'/);
  assert.match(rules, /function isValidTeachingJournal\(data\)/);
  assert.match(rules, /function isValidQuestionBankItem\(data\)/);
  assert.match(rules, /function isValidAssessment\(data\)/);
  assert.match(rules, /function isValidScore\(data\)/);
  assert.match(rules, /function isValidScoreHistory\(data\)/);
  assert.match(rules, /match \/teachingJournals\/\{journalId\}[\s\S]*isSchoolTeacher\(schoolId\)/);
  assert.match(rules, /match \/questionBank\/\{questionId\}[\s\S]*isSchoolTeacher\(schoolId\)/);
  assert.match(rules, /match \/assessments\/\{assessmentId\}[\s\S]*isSchoolTeacher\(schoolId\)/);
  assert.match(rules, /match \/scores\/\{scoreId\}[\s\S]*allow delete:\s*if false;/);
  assert.match(rules, /match \/scoreHistory\/\{historyId\}[\s\S]*allow update:\s*if false;[\s\S]*allow delete:\s*if false;/);
});

test('Stage 7 Tahfidz collections enforce teacher-only writes, verse-range validation, and no hard delete on records', () => {
  assert.match(rules, /function isValidTahfidzTarget\(data\)/);
  assert.match(rules, /function isValidTahfidzRecord\(data\)/);
  assert.match(rules, /data\.semester in \['ganjil', 'genap', 'tahunan'\]/);
  assert.match(rules, /data\.verseCount == \(data\.endVerse - data\.startVerse \+ 1\)/);
  assert.match(rules, /match \/tahfidzTargets\/\{targetId\}[\s\S]*isSchoolTeacher\(schoolId\)/);
  assert.match(rules, /match \/tahfidzTargets\/\{targetId\}[\s\S]*resource\.data\.schoolId == schoolId[\s\S]*resource\.data\.isPublished == true/);
  assert.match(rules, /match \/tahfidzRecords\/\{recordId\}[\s\S]*resource\.data\.schoolId == schoolId[\s\S]*isLinkedParentOfStudent\(schoolId, resource\.data\.studentId\)/);
  assert.match(rules, /match \/tahfidzRecords\/\{recordId\}[\s\S]*isSchoolTeacher\(schoolId\)/);
  assert.match(rules, /match \/tahfidzRecords\/\{recordId\}[\s\S]*allow delete:\s*if false;/);
});

test('Stage 8 & 9 documentArchives enforce schema, safe HTTP(S) URLs, and storage rules are hardened', () => {
  assert.match(rules, /function isValidDocumentArchive\(data\)/);
  assert.match(rules, /isOptionalHttpUrl\(data, 'fileUrl', 500\)/);
  assert.match(rules, /match \/documentArchives\/\{docId\}/);
  const storageRules = fs.readFileSync(path.resolve('storage.rules'), 'utf8');
  assert.match(storageRules, /function isBootstrappedAdmin\(\)/);
  assert.match(storageRules, /firestore\.exists\(/);
});


