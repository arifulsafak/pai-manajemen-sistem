import { ISO_DATE_PATTERN, TAHFIDZ_PASSING_SCORE } from './constants';
import { getSurahMeta } from './quranSurahs';
import type {
  ClassRoom,
  DocumentSemesterScope,
  Student,
  TahfidzPredicate,
  TahfidzRecord,
  TahfidzRecordFormInput,
  TahfidzStatus,
  TahfidzTarget,
  TahfidzTargetFormInput,
} from '../types';

export function formatTahfidzTargetSemesterLabel(semester: DocumentSemesterScope): string {
  if (semester === 'tahunan') return '2 Semester (Ganjil & Genap)';
  return semester === 'ganjil' ? 'Semester Ganjil' : 'Semester Genap';
}

export interface TahfidzScoreSummary {
  averageScore: number;
  predicate: TahfidzPredicate;
  status: TahfidzStatus;
}

export function computeTahfidzEvaluation(
  fluencyScore: number,
  accuracyScore: number,
  tajwidScore: number,
  makhrajScore: number,
  adabScore: number,
  passingScore: number = TAHFIDZ_PASSING_SCORE
): TahfidzScoreSummary {
  const clamp = (v: number) =>
    Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));
  const avg =
    Math.round(
      ((clamp(fluencyScore) +
        clamp(accuracyScore) +
        clamp(tajwidScore) +
        clamp(makhrajScore) +
        clamp(adabScore)) /
        5) *
        10
    ) / 10;

  let predicate: TahfidzPredicate;
  if (avg >= 90) predicate = 'mumtaz';
  else if (avg >= 82) predicate = 'jayyid_jiddan';
  else if (avg >= 75) predicate = 'jayyid';
  else if (avg >= 65) predicate = 'maqbul';
  else predicate = 'perlu_bimbingan';

  return {
    averageScore: avg,
    predicate,
    status: avg >= passingScore ? 'lulus' : 'ulang',
  };
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateTahfidzTargetForm(
  input: TahfidzTargetFormInput
): ValidationResult {
  const errors: Record<string, string> = {};

  if (!input.classId.trim()) {
    errors.classId = 'Pilih kelas sasaran target.';
  }
  if (input.scope === 'student' && !input.studentId.trim()) {
    errors.studentId = 'Pilih peserta didik untuk target perorangan.';
  }
  const surah = getSurahMeta(input.surahNumber);
  if (!surah) {
    errors.surahNumber = 'Pilih surah Al-Qur’an yang valid (1–114).';
  } else {
    if (!Number.isInteger(input.startVerse) || input.startVerse < 1 || input.startVerse > surah.totalVerses) {
      errors.startVerse = `Ayat mulai harus 1–${surah.totalVerses} untuk surah ${surah.nameLatin}.`;
    }
    if (
      !Number.isInteger(input.endVerse) ||
      input.endVerse < input.startVerse ||
      input.endVerse > surah.totalVerses
    ) {
      errors.endVerse = `Ayat akhir harus ${Math.max(1, input.startVerse)}–${surah.totalVerses} untuk surah ${surah.nameLatin}.`;
    }
  }
  if (input.dueDate.trim() && !ISO_DATE_PATTERN.test(input.dueDate.trim())) {
    errors.dueDate = 'Format tanggal target harus YYYY-MM-DD.';
  }
  if (input.notes.trim().length > 400) {
    errors.notes = 'Catatan maksimal 400 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateTahfidzRecordForm(
  input: TahfidzRecordFormInput
): ValidationResult {
  const errors: Record<string, string> = {};

  if (!input.studentId.trim()) {
    errors.studentId = 'Pilih peserta didik.';
  }
  if (!ISO_DATE_PATTERN.test(input.date.trim())) {
    errors.date = 'Tanggal setoran wajib berformat YYYY-MM-DD.';
  }
  const surah = getSurahMeta(input.surahNumber);
  if (!surah) {
    errors.surahNumber = 'Pilih surah Al-Qur’an yang valid (1–114).';
  } else {
    if (!Number.isInteger(input.startVerse) || input.startVerse < 1 || input.startVerse > surah.totalVerses) {
      errors.startVerse = `Ayat mulai harus 1–${surah.totalVerses} untuk surah ${surah.nameLatin}.`;
    }
    if (
      !Number.isInteger(input.endVerse) ||
      input.endVerse < input.startVerse ||
      input.endVerse > surah.totalVerses
    ) {
      errors.endVerse = `Ayat akhir harus ${Math.max(1, input.startVerse)}–${surah.totalVerses} untuk surah ${surah.nameLatin}.`;
    }
  }

  const scoreFields: Array<{ key: keyof TahfidzRecordFormInput; label: string }> = [
    { key: 'fluencyScore', label: 'Kelancaran' },
    { key: 'accuracyScore', label: 'Ketepatan' },
    { key: 'tajwidScore', label: 'Tajwid' },
    { key: 'makhrajScore', label: 'Makhraj' },
    { key: 'adabScore', label: 'Adab' },
  ];
  for (const field of scoreFields) {
    const val = input[field.key] as number;
    if (!Number.isInteger(val) || val < 0 || val > 100) {
      errors[field.key] = `Skor ${field.label} harus bilangan bulat 0–100.`;
    }
  }

  const exLen = input.examinerName.trim().length;
  if (exLen < 2 || exLen > 120) {
    errors.examinerName = 'Nama penyimak wajib 2–120 karakter.';
  }
  if (input.notes.trim().length > 600) {
    errors.notes = 'Catatan maksimal 600 karakter.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Counts unique verses memorized (passed 'setoran' records) per student without double counting repeats.
 */
export function countUniquePassedVerses(records: TahfidzRecord[]): number {
  const uniqueKeys = new Set<string>();
  for (const r of records) {
    if (r.entryType === 'setoran' && r.status === 'lulus') {
      for (let v = r.startVerse; v <= r.endVerse; v += 1) {
        uniqueKeys.add(`${r.surahNumber}:${v}`);
      }
    }
  }
  return uniqueKeys.size;
}

/**
 * Counts unique verses from a list of targets applicable to a student or class.
 */
export function countUniqueTargetVerses(targets: TahfidzTarget[]): number {
  const uniqueKeys = new Set<string>();
  for (const t of targets) {
    for (let v = t.startVerse; v <= t.endVerse; v += 1) {
      uniqueKeys.add(`${t.surahNumber}:${v}`);
    }
  }
  return uniqueKeys.size;
}

export function countCoveredTargetVerses(
  targets: TahfidzTarget[],
  records: TahfidzRecord[]
): number {
  const memorized = new Set<string>();
  for (const r of records) {
    if (r.entryType === 'setoran' && r.status === 'lulus') {
      for (let v = r.startVerse; v <= r.endVerse; v += 1) {
        memorized.add(`${r.surahNumber}:${v}`);
      }
    }
  }
  const targetKeys = new Set<string>();
  for (const t of targets) {
    for (let v = t.startVerse; v <= t.endVerse; v += 1) {
      targetKeys.add(`${t.surahNumber}:${v}`);
    }
  }
  let covered = 0;
  for (const key of targetKeys) {
    if (memorized.has(key)) covered += 1;
  }
  return covered;
}

export interface StudentTahfidzProgress {
  studentId: string;
  studentName: string;
  nis: string;
  classId: string;
  className: string;
  grade: number;
  setoranCount: number;
  murajaahCount: number;
  passedVerseCount: number;
  targetVerseCount: number;
  coveredTargetVerses: number;
  targetPct: number;
  averageScore: number;
  aspectAverages: {
    fluency: number;
    accuracy: number;
    tajwid: number;
    makhraj: number;
    adab: number;
  };
  surahsTouched: number[];
  latestDate: string;
}

export function computeStudentTahfidzProgress(
  students: Student[],
  classes: ClassRoom[],
  targets: TahfidzTarget[],
  records: TahfidzRecord[]
): StudentTahfidzProgress[] {
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const recordsByStudent = new Map<string, TahfidzRecord[]>();
  for (const r of records) {
    const arr = recordsByStudent.get(r.studentId) || [];
    arr.push(r);
    recordsByStudent.set(r.studentId, arr);
  }

  return students
    .map((stu) => {
      const stuRecords = recordsByStudent.get(stu.id) || [];
      const stuTargets = targets.filter(
        (t) =>
          (t.scope === 'class' && t.classId === stu.currentClassId) ||
          (t.scope === 'student' && t.studentId === stu.id)
      );
      const passedVerseCount = countUniquePassedVerses(stuRecords);
      const targetVerseCount = countUniqueTargetVerses(stuTargets);
      const coveredTargetVerses = countCoveredTargetVerses(stuTargets, stuRecords);
      const targetPct =
        targetVerseCount > 0
          ? Math.round((coveredTargetVerses / targetVerseCount) * 1000) / 10
          : 0;

      const count = stuRecords.length;
      const sumAvg = stuRecords.reduce((a, r) => a + r.averageScore, 0);
      const sumAspect = (key: keyof Pick<TahfidzRecord, 'fluencyScore' | 'accuracyScore' | 'tajwidScore' | 'makhrajScore' | 'adabScore'>) =>
        count > 0
          ? Math.round((stuRecords.reduce((a, r) => a + r[key], 0) / count) * 10) / 10
          : 0;

      const surahSet = new Set<number>();
      let latestDate = '';
      for (const r of stuRecords) {
        if (r.entryType === 'setoran' && r.status === 'lulus') {
          surahSet.add(r.surahNumber);
        }
        if (r.date > latestDate) latestDate = r.date;
      }

      return {
        studentId: stu.id,
        studentName: stu.fullName,
        nis: stu.nis,
        classId: stu.currentClassId,
        className: classMap.get(stu.currentClassId)?.name || `Kelas ${stu.currentGrade}`,
        grade: stu.currentGrade,
        setoranCount: stuRecords.filter((r) => r.entryType === 'setoran').length,
        murajaahCount: stuRecords.filter((r) => r.entryType === 'murajaah').length,
        passedVerseCount,
        targetVerseCount,
        coveredTargetVerses,
        targetPct,
        averageScore: count > 0 ? Math.round((sumAvg / count) * 10) / 10 : 0,
        aspectAverages: {
          fluency: sumAspect('fluencyScore'),
          accuracy: sumAspect('accuracyScore'),
          tajwid: sumAspect('tajwidScore'),
          makhraj: sumAspect('makhrajScore'),
          adab: sumAspect('adabScore'),
        },
        surahsTouched: Array.from(surahSet).sort((a, b) => a - b),
        latestDate,
      };
    })
    .sort((a, b) => {
      if (a.grade !== b.grade) return a.grade - b.grade;
      return a.studentName.localeCompare(b.studentName);
    });
}

export interface ClassTahfidzSummary {
  classId: string;
  className: string;
  grade: number;
  studentCount: number;
  activeStudentCount: number;
  totalSetoran: number;
  totalMurajaah: number;
  averageTargetPct: number;
  averageScore: number;
}

export function computeClassTahfidzSummary(
  classes: ClassRoom[],
  studentProgress: StudentTahfidzProgress[]
): ClassTahfidzSummary[] {
  return classes
    .map((cls) => {
      const list = studentProgress.filter((p) => p.classId === cls.id);
      const withRecords = list.filter((p) => p.setoranCount + p.murajaahCount > 0);
      const withTargets = list.filter((p) => p.targetVerseCount > 0);

      const avgPct =
        withTargets.length > 0
          ? Math.round(
              (withTargets.reduce((a, p) => a + p.targetPct, 0) / withTargets.length) * 10
            ) / 10
          : 0;
      const avgScore =
        withRecords.length > 0
          ? Math.round(
              (withRecords.reduce((a, p) => a + p.averageScore, 0) / withRecords.length) * 10
            ) / 10
          : 0;

      return {
        classId: cls.id,
        className: cls.name,
        grade: cls.grade,
        studentCount: list.length,
        activeStudentCount: withRecords.length,
        totalSetoran: list.reduce((a, p) => a + p.setoranCount, 0),
        totalMurajaah: list.reduce((a, p) => a + p.murajaahCount, 0),
        averageTargetPct: avgPct,
        averageScore: avgScore,
      };
    })
    .sort((a, b) => a.grade - b.grade);
}

// ------------------------------------------------------------------
// Mobile-First 1–4 Rubric Scoring & Class Status Helpers
// ------------------------------------------------------------------
export type TahfidzLevel = 1 | 2 | 3 | 4;

export interface TahfidzLevelScores {
  fluency: TahfidzLevel;
  accuracy: TahfidzLevel;
  tajwid: TahfidzLevel;
  makhraj: TahfidzLevel;
  adab: TahfidzLevel;
}

export interface TahfidzLevelEvaluation extends TahfidzScoreSummary {
  totalRawScore: number;
  maxRawScore: number;
  finalScore: number;
  scaledScores: {
    fluencyScore: number;
    accuracyScore: number;
    tajwidScore: number;
    makhrajScore: number;
    adabScore: number;
  };
}

/**
 * Returns local device date as YYYY-MM-DD (avoids UTC offset shifting the day in WIB/WITA/WIT).
 */
export function getLocalTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function clampTahfidzLevel(value: number): TahfidzLevel {
  if (!Number.isFinite(value)) return 3;
  const rounded = Math.round(value);
  if (rounded <= 1) return 1;
  if (rounded >= 4) return 4;
  return rounded as TahfidzLevel;
}

export function level4ToScore100(level: number): number {
  return clampTahfidzLevel(level) * 25;
}

export function score100ToLevel4(score: number): TahfidzLevel {
  if (!Number.isFinite(score)) return 3;
  return clampTahfidzLevel(score / 25);
}

/**
 * Calculates final score using the explicit formula:
 * Nilai akhir = (Jumlah skor / 20) × 100
 * Matches the existing 0–100 schema exactly when each 1–4 level is stored as level × 25.
 */
export function computeLevel4Evaluation(
  levels: TahfidzLevelScores,
  passingScore: number = TAHFIDZ_PASSING_SCORE
): TahfidzLevelEvaluation {
  const fluency = clampTahfidzLevel(levels.fluency);
  const accuracy = clampTahfidzLevel(levels.accuracy);
  const tajwid = clampTahfidzLevel(levels.tajwid);
  const makhraj = clampTahfidzLevel(levels.makhraj);
  const adab = clampTahfidzLevel(levels.adab);

  const totalRawScore = fluency + accuracy + tajwid + makhraj + adab;
  const maxRawScore = 20;
  const finalScore = Math.round((totalRawScore / maxRawScore) * 1000) / 10;

  const scaledScores = {
    fluencyScore: fluency * 25,
    accuracyScore: accuracy * 25,
    tajwidScore: tajwid * 25,
    makhrajScore: makhraj * 25,
    adabScore: adab * 25,
  };

  const base = computeTahfidzEvaluation(
    scaledScores.fluencyScore,
    scaledScores.accuracyScore,
    scaledScores.tajwidScore,
    scaledScores.makhrajScore,
    scaledScores.adabScore,
    passingScore
  );

  return {
    ...base,
    averageScore: finalScore,
    totalRawScore,
    maxRawScore,
    finalScore,
    scaledScores,
  };
}

export interface TahfidzDuplicateCheckResult {
  isDuplicate: boolean;
  source: 'server' | 'queue' | null;
  matchedRecord?: TahfidzRecord;
}

export interface TahfidzQueuedPayload {
  academicYearId: string;
  input: TahfidzRecordFormInput;
  studentName?: string;
  classId?: string;
  className?: string;
  grade?: number;
  phase?: 'A' | 'B' | 'C';
  surahName?: string;
  averageScore?: number;
  status?: TahfidzStatus;
}

export function extractPendingTahfidzItems(
  queueItems: Array<{
    entityType: string;
    operation: string;
    status: string;
    documentId: string;
    payload: Record<string, unknown>;
  }>,
  academicYearId?: string
): Array<{
  documentId: string;
  operation: string;
  status: string;
  data: TahfidzQueuedPayload;
}> {
  const result: Array<{
    documentId: string;
    operation: string;
    status: string;
    data: TahfidzQueuedPayload;
  }> = [];

  for (const item of queueItems) {
    if (item.entityType !== 'tahfidzRecord') continue;
    if (item.status === 'synced') continue;
    const raw = item.payload as unknown as TahfidzQueuedPayload;
    if (!raw?.input) continue;
    if (academicYearId && raw.academicYearId && raw.academicYearId !== academicYearId) {
      continue;
    }
    result.push({
      documentId: item.documentId,
      operation: item.operation,
      status: item.status,
      data: raw,
    });
  }
  return result;
}

export function findDuplicateTahfidzRecord(
  records: TahfidzRecord[],
  pendingQueueItems: Array<{
    entityType: string;
    operation: string;
    status: string;
    documentId: string;
    payload: Record<string, unknown>;
  }>,
  candidate: Pick<
    TahfidzRecordFormInput,
    'studentId' | 'date' | 'entryType' | 'surahNumber' | 'startVerse' | 'endVerse'
  >,
  editingRecordId?: string,
  academicYearId?: string
): TahfidzDuplicateCheckResult {
  if (!candidate.studentId) {
    return { isDuplicate: false, source: null };
  }
  const serverMatch = records.find(
    (r) =>
      r.id !== editingRecordId &&
      r.studentId === candidate.studentId &&
      r.date === candidate.date &&
      r.entryType === candidate.entryType &&
      r.surahNumber === candidate.surahNumber &&
      r.startVerse === candidate.startVerse &&
      r.endVerse === candidate.endVerse
  );
  if (serverMatch) {
    return { isDuplicate: true, source: 'server', matchedRecord: serverMatch };
  }

  const pending = extractPendingTahfidzItems(pendingQueueItems, academicYearId);
  const queueMatch = pending.find(
    (q) =>
      q.documentId !== editingRecordId &&
      q.operation === 'create' &&
      q.data.input.studentId === candidate.studentId &&
      q.data.input.date === candidate.date &&
      q.data.input.entryType === candidate.entryType &&
      q.data.input.surahNumber === candidate.surahNumber &&
      q.data.input.startVerse === candidate.startVerse &&
      q.data.input.endVerse === candidate.endVerse
  );
  if (queueMatch) {
    return { isDuplicate: true, source: 'queue' };
  }

  return { isDuplicate: false, source: null };
}

export type DailyDepositStatus = 'belum_setor' | 'sudah_setor' | 'perlu_bimbingan';

export interface StudentDailyDepositRow {
  student: Student;
  status: DailyDepositStatus;
  pendingSync: boolean;
  pendingStatus?: string;
  latestRecord: TahfidzRecord | null;
  latestScore: number | null;
  latestSurahLabel: string;
}

export interface DailyDepositSummary {
  total: number;
  sudahSetor: number;
  perluBimbingan: number;
  belumSetor: number;
  pendingSync: number;
}

export function computeDailyClassDepositStatuses(
  classStudents: Student[],
  records: TahfidzRecord[],
  pendingQueueItems: Array<{
    entityType: string;
    operation: string;
    status: string;
    documentId: string;
    payload: Record<string, unknown>;
  }>,
  dateIso: string,
  entryType?: 'setoran' | 'murajaah',
  academicYearId?: string
): { rows: StudentDailyDepositRow[]; summary: DailyDepositSummary } {
  const sorted = [...classStudents].sort((a, b) =>
    a.fullName.localeCompare(b.fullName, 'id')
  );
  const pending = extractPendingTahfidzItems(pendingQueueItems, academicYearId);

  const rows: StudentDailyDepositRow[] = sorted.map((student) => {
    const dayRecords = records.filter(
      (r) =>
        r.studentId === student.id &&
        r.date === dateIso &&
        (!entryType || r.entryType === entryType)
    );
    const studentPending = pending.filter(
      (q) =>
        q.data.input.studentId === student.id &&
        q.data.input.date === dateIso &&
        (!entryType || q.data.input.entryType === entryType)
    );

    const latestRecord = dayRecords[0] || null;
    const latestPending = studentPending[0] || null;

    if (latestPending) {
      const pendingEval = computeTahfidzEvaluation(
        latestPending.data.input.fluencyScore,
        latestPending.data.input.accuracyScore,
        latestPending.data.input.tajwidScore,
        latestPending.data.input.makhrajScore,
        latestPending.data.input.adabScore
      );
      const surahMeta = getSurahMeta(latestPending.data.input.surahNumber);
      const surahName =
        latestPending.data.surahName || surahMeta?.nameLatin || `Surah ${latestPending.data.input.surahNumber}`;
      return {
        student,
        status: pendingEval.status === 'lulus' ? 'sudah_setor' : 'perlu_bimbingan',
        pendingSync: true,
        pendingStatus: latestPending.status,
        latestRecord,
        latestScore: pendingEval.averageScore,
        latestSurahLabel: `${surahName} : ${latestPending.data.input.startVerse}–${latestPending.data.input.endVerse}`,
      };
    }

    if (latestRecord) {
      return {
        student,
        status: latestRecord.status === 'lulus' ? 'sudah_setor' : 'perlu_bimbingan',
        pendingSync: false,
        latestRecord,
        latestScore: latestRecord.averageScore,
        latestSurahLabel: `${latestRecord.surahName} : ${latestRecord.startVerse}–${latestRecord.endVerse}`,
      };
    }

    return {
      student,
      status: 'belum_setor',
      pendingSync: false,
      latestRecord: null,
      latestScore: null,
      latestSurahLabel: '',
    };
  });

  const summary: DailyDepositSummary = {
    total: rows.length,
    sudahSetor: rows.filter((r) => r.status === 'sudah_setor').length,
    perluBimbingan: rows.filter((r) => r.status === 'perlu_bimbingan').length,
    belumSetor: rows.filter((r) => r.status === 'belum_setor').length,
    pendingSync: rows.filter((r) => r.pendingSync).length,
  };

  return { rows, summary };
}

/**
 * Picks the next student in the class after currentStudentId, prioritizing those
 * with status 'belum_setor' so the teacher can flow smoothly through the roster.
 */
export function getNextStudentInRoster(
  rows: StudentDailyDepositRow[],
  currentStudentId: string
): Student | null {
  if (rows.length <= 1) return null;
  const currentIdx = rows.findIndex((r) => r.student.id === currentStudentId);
  if (currentIdx === -1) return rows[0]?.student || null;

  // Prefer the next student who has NOT deposited yet
  for (let offset = 1; offset < rows.length; offset += 1) {
    const candidate = rows[(currentIdx + offset) % rows.length];
    if (candidate.status === 'belum_setor' && candidate.student.id !== currentStudentId) {
      return candidate.student;
    }
  }
  // Otherwise move sequentially to the next student in the roster
  return rows[(currentIdx + 1) % rows.length]?.student || null;
}
