import * as XLSX from 'xlsx';
import {
  ASSESSMENT_TYPE_LABELS,
  COGNITIVE_LEVEL_LABELS,
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  ROMAN_GRADE,
  SCORE_STATUS_LABELS,
  TAHFIDZ_ENTRY_LABELS,
  TAHFIDZ_PREDICATE_LABELS,
  TAHFIDZ_STATUS_LABELS,
} from './constants';
import { sanitizeExcelCell } from './studentUtils';
import {
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_CATEGORY_LABELS,
} from './attitudeConstants';
import { HABITUATION_STATUS_LABELS } from './gradeImportUtils';
import type { ClassRecapRow, TpAnalyticRow } from './assessmentUtils';
import type {
  StudentSummativeSummaryRow,
  SummativeTpRow,
} from './summativeGradeUtils';
import type { IntegratedStudentStage3Row } from './attitudeDisciplineUtils';
import type { IntegratedStudentStage4Row } from './tahfidzHabituationUtils';
import {
  COMPONENT_LABELS,
  formatWeightSummary,
  type FinalReportEngineRow,
  type WeightConfigValues,
} from './finalReportUtils';
import {
  buildCsvContent,
  buildStudentSourceTraceability,
  type AnnualStudentRecapRow,
  type ClassComparisonRow,
  type FivePillarAnalytics,
  type ReportPeriodScope,
} from './gradebookReportUtils';
import type {
  Assessment,
  GradebookChangeLog,
  GradebookExemption,
  LearningObjective,
  QuestionBankItem,
  Score,
  TeachingJournal,
} from '../types';

function safeFileSlug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'ta';
}

export function exportJournalsToExcel(
  journals: TeachingJournal[],
  tps: LearningObjective[],
  yearName: string
): void {
  const tpMap = new Map(tps.map((t) => [t.id, t.code]));

  const rows = journals.map((j, idx) => ({
    No: idx + 1,
    Tanggal: sanitizeExcelCell(j.date),
    Semester: j.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    Kelas: sanitizeExcelCell(j.className),
    Fase: j.phase,
    'Jumlah JP': j.jpCount,
    'Kode TP': sanitizeExcelCell(tpMap.get(j.learningObjectiveId) || ''),
    'Materi Pokok': sanitizeExcelCell(j.materialTitle),
    Metode: sanitizeExcelCell(j.method),
    Aktivitas: sanitizeExcelCell(j.activities),
    Hadir: j.attendanceSummary?.hadir ?? 0,
    Sakit: j.attendanceSummary?.sakit ?? 0,
    Izin: j.attendanceSummary?.izin ?? 0,
    Alpha: j.attendanceSummary?.alpha ?? 0,
    'Total Siswa': j.attendanceSummary?.total ?? 0,
    Refleksi: sanitizeExcelCell(j.reflection),
    'Tindak Lanjut': sanitizeExcelCell(j.followUp),
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 6 },
    { wch: 10 },
    { wch: 12 },
    { wch: 28 },
    { wch: 22 },
    { wch: 40 },
    { wch: 7 },
    { wch: 7 },
    { wch: 7 },
    { wch: 7 },
    { wch: 11 },
    { wch: 28 },
    { wch: 28 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Jurnal Mengajar');
  XLSX.writeFile(wb, `jurnal-mengajar-pai-${safeFileSlug(yearName)}.xlsx`);
}

export function exportQuestionBankToExcel(
  questions: QuestionBankItem[],
  tps: LearningObjective[],
  yearName: string
): void {
  const tpMap = new Map(tps.map((t) => [t.id, t.code]));

  const rows = questions.map((q, idx) => ({
    No: idx + 1,
    Fase: q.phase,
    Kelas: ROMAN_GRADE[q.grade] || String(q.grade),
    Semester: q.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    Elemen: sanitizeExcelCell(q.element),
    'Kode TP': sanitizeExcelCell(tpMap.get(q.learningObjectiveId) || ''),
    'Bentuk Soal': QUESTION_TYPE_LABELS[q.questionType],
    'Level Kognitif': COGNITIVE_LEVEL_LABELS[q.cognitiveLevel],
    Kesukaran: DIFFICULTY_LABELS[q.difficulty],
    'Indikator (Kisi-Kisi)': sanitizeExcelCell(q.indicator),
    'Rumusan Soal': sanitizeExcelCell(q.prompt),
    Opsi: sanitizeExcelCell(q.options.filter(Boolean).join(' | ')),
    'Kunci Jawaban': sanitizeExcelCell(q.answerKey),
    'Skor Maks': q.maxScore,
    Referensi: sanitizeExcelCell(q.sourceReference || ''),
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 6 },
    { wch: 7 },
    { wch: 10 },
    { wch: 22 },
    { wch: 12 },
    { wch: 18 },
    { wch: 16 },
    { wch: 11 },
    { wch: 32 },
    { wch: 44 },
    { wch: 34 },
    { wch: 22 },
    { wch: 10 },
    { wch: 22 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Bank Soal & Kisi-Kisi');
  XLSX.writeFile(wb, `bank-soal-kisi-kisi-pai-${safeFileSlug(yearName)}.xlsx`);
}

export function exportAssessmentScoresToExcel(
  assessment: Assessment,
  scores: Score[],
  yearName: string
): void {
  const rows = scores
    .slice()
    .sort((a, b) => a.studentName.localeCompare(b.studentName))
    .map((s, idx) => ({
      No: idx + 1,
      'Nama Siswa': sanitizeExcelCell(s.studentName),
      'Nilai Awal': s.rawScore,
      Remedial: s.hasRemedial ? 'Ya' : 'Tidak',
      'Nilai Remedial': s.hasRemedial ? s.remedialScore : '',
      'Nilai Akhir': s.finalScore,
      KKTP: assessment.kktpScore,
      Status: SCORE_STATUS_LABELS[s.status],
      'Catatan Remedial': sanitizeExcelCell(s.remedialNote),
      'Catatan Pengayaan': sanitizeExcelCell(s.enrichmentNote),
      'Umpan Balik': sanitizeExcelCell(s.feedback),
      Revisi: s.revisionCount,
      'Alasan Terakhir': sanitizeExcelCell(s.lastChangeReason),
    }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 11 },
    { wch: 10 },
    { wch: 14 },
    { wch: 11 },
    { wch: 7 },
    { wch: 16 },
    { wch: 26 },
    { wch: 26 },
    { wch: 26 },
    { wch: 8 },
    { wch: 24 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar Nilai');
  XLSX.writeFile(
    wb,
    `nilai-${safeFileSlug(assessment.title)}-${safeFileSlug(yearName)}.xlsx`
  );
}

export function exportAnalysisRecapToExcel(
  tpRows: TpAnalyticRow[],
  recapRows: ClassRecapRow[],
  assessments: Assessment[],
  yearName: string,
  classLabel: string
): void {
  const wb = XLSX.utils.book_new();

  const tpSheetRows = tpRows.map((r, idx) => ({
    No: idx + 1,
    'Kode TP': sanitizeExcelCell(r.code),
    Kelas: ROMAN_GRADE[r.grade] || String(r.grade),
    Semester: r.semester === 'ganjil' ? 'Ganjil' : 'Genap',
    Elemen: sanitizeExcelCell(r.element),
    'Deskripsi TP': sanitizeExcelCell(r.description),
    'Jml Asesmen': r.assessmentCount,
    'Jml Nilai': r.scoreCount,
    'Rata-rata': r.averageScore,
    Tuntas: r.tuntasCount,
    Pengayaan: r.pengayaanCount,
    'Perlu Remedial': r.remedialCount,
    'Ketuntasan (%)': r.passRatePct,
  }));
  const wsTp = XLSX.utils.json_to_sheet(tpSheetRows);
  wsTp['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 7 },
    { wch: 10 },
    { wch: 22 },
    { wch: 42 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 9 },
    { wch: 11 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTp, 'Analisis Ketercapaian TP');

  const recapSheetRows = recapRows.map((row, idx) => {
    const base: Record<string, string | number> = {
      No: idx + 1,
      NIS: sanitizeExcelCell(row.nis),
      'Nama Siswa': sanitizeExcelCell(row.studentName),
      Kelas: ROMAN_GRADE[row.grade] || String(row.grade),
    };
    for (const a of assessments) {
      const colName = sanitizeExcelCell(
        `${a.title} (${ASSESSMENT_TYPE_LABELS[a.type]})`
      );
      base[colName] = row.scoresByAssessment[a.id]?.finalScore ?? '';
    }
    base['Rata-rata Berbobot'] = row.weightedAverage;
    base['Belum Dinilai'] = row.missingCount;
    base['Jml Remedial'] = row.remedialCount;
    base['Status Akhir'] =
      row.overallStatus === 'belum_dinilai'
        ? 'Belum Dinilai'
        : SCORE_STATUS_LABELS[row.overallStatus];
    return base;
  });

  const wsRecap = XLSX.utils.json_to_sheet(recapSheetRows);
  wsRecap['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 28 },
    { wch: 8 },
    ...assessments.map(() => ({ wch: 18 })),
    { wch: 18 },
    { wch: 13 },
    { wch: 12 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRecap, 'Rekap Nilai Kelas');

  XLSX.writeFile(
    wb,
    `rekap-analisis-pai-${safeFileSlug(classLabel)}-${safeFileSlug(yearName)}.xlsx`
  );
}

export function exportSummativeRecapToExcel(params: {
  rows: StudentSummativeSummaryRow[];
  summativeAssessments: Assessment[];
  supportingAssessments: Assessment[];
  tpRows: SummativeTpRow[];
  yearName: string;
  semester: string;
  classLabel: string;
  allScores: Score[];
}): void {
  const {
    rows,
    summativeAssessments,
    supportingAssessments,
    tpRows,
    yearName,
    semester,
    classLabel,
    allScores,
  } = params;

  const wb = XLSX.utils.book_new();
  const totalWeight = summativeAssessments.reduce((s, a) => s + a.weight, 0);

  // Sheet 1: Rekap Akademik Sumatif (report-card eligible only)
  const recapData = rows.map((row, idx) => {
    const base: Record<string, string | number> = {
      No: idx + 1,
      NIS: sanitizeExcelCell(row.nis),
      NISN: sanitizeExcelCell(row.nisn),
      'Nama Siswa': sanitizeExcelCell(row.studentName),
      Kelas: ROMAN_GRADE[row.grade] || String(row.grade),
    };
    for (const a of summativeAssessments) {
      const cell = row.cellsByAssessment[a.id];
      const header = sanitizeExcelCell(
        `${a.title} (${ASSESSMENT_TYPE_LABELS[a.type]} | b:${a.weight})`
      );
      if (!cell) {
        base[header] = '';
      } else if (cell.hasRemedial) {
        base[header] = `${cell.finalScore} (awal:${cell.rawScore})`;
      } else {
        base[header] = cell.finalScore;
      }
    }
    base['Rata-rata Awal'] = row.rawWeightedAverage ?? '';
    base['Nilai Akademik Akhir'] = row.weightedAverage ?? '';
    base['Predikat'] = row.predicate.code;
    base['Jml Remedial'] = row.remedialCompletedCount;
    base['Belum Dinilai'] = row.missingSummativeCount;
    base['Status'] =
      row.overallStatus === 'belum_dinilai'
        ? 'Belum Dinilai'
        : SCORE_STATUS_LABELS[row.overallStatus];
    base['Jml Formatif Pendukung (Non-Rapor)'] = row.supportingScoreCount;
    return base;
  });
  const wsRecap = XLSX.utils.json_to_sheet(recapData);
  wsRecap['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 14 },
    { wch: 28 },
    { wch: 7 },
    ...summativeAssessments.map(() => ({ wch: 20 })),
    { wch: 14 },
    { wch: 18 },
    { wch: 9 },
    { wch: 12 },
    { wch: 13 },
    { wch: 16 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRecap, 'RekapAkademikSumatif');

  // Sheet 2: Rincian Asesmen & Bobot
  const asmData = [
    ...summativeAssessments.map((a, idx) => ({
      No: idx + 1,
      Judul: sanitizeExcelCell(a.title),
      Kategori: 'SUMATIF (Masuk Nilai Akademik)',
      Jenis: ASSESSMENT_TYPE_LABELS[a.type],
      Kelas: sanitizeExcelCell(a.className),
      Tanggal: sanitizeExcelCell(a.date),
      'Skor Maks': a.maxScore,
      KKTP: a.kktpScore,
      Bobot: a.weight,
      'Kontribusi (%)': totalWeight > 0 ? Math.round((a.weight / totalWeight) * 1000) / 10 : 0,
    })),
    ...supportingAssessments.map((a, idx) => ({
      No: summativeAssessments.length + idx + 1,
      Judul: sanitizeExcelCell(a.title),
      Kategori: 'PENDUKUNG (Tidak Masuk Rapor)',
      Jenis: ASSESSMENT_TYPE_LABELS[a.type],
      Kelas: sanitizeExcelCell(a.className),
      Tanggal: sanitizeExcelCell(a.date),
      'Skor Maks': a.maxScore,
      KKTP: a.kktpScore,
      Bobot: 0,
      'Kontribusi (%)': 0,
    })),
  ];
  const wsAsm = XLSX.utils.json_to_sheet(asmData);
  wsAsm['!cols'] = [
    { wch: 5 },
    { wch: 30 },
    { wch: 30 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
    { wch: 8 },
    { wch: 8 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAsm, 'RincianAsesmenBobot');

  // Sheet 3: Capaian TP Sumatif
  const tpData = tpRows.map((r, idx) => ({
    No: idx + 1,
    'Kode TP': sanitizeExcelCell(r.code),
    Elemen: sanitizeExcelCell(r.element),
    'Deskripsi TP': sanitizeExcelCell(r.description),
    'Jml Asesmen': r.assessmentCount,
    'Jml Nilai': r.scoreCount,
    'Rata-rata (0-100)': r.averageNormalized,
    Tuntas: r.tuntasCount,
    Pengayaan: r.pengayaanCount,
    'Perlu Remedial': r.remedialCount,
    'Ketuntasan (%)': r.passRatePct,
  }));
  const wsTp = XLSX.utils.json_to_sheet(tpData);
  wsTp['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 22 },
    { wch: 42 },
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
    { wch: 9 },
    { wch: 11 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTp, 'CapaianTP');

  // Sheet 4: Data Pendukung Formatif (explicitly labeled non-report)
  const supMap = new Map(supportingAssessments.map((a) => [a.id, a]));
  const supScores = allScores
    .filter((s) => supMap.has(s.assessmentId))
    .map((s, idx) => {
      const a = supMap.get(s.assessmentId)!;
      return {
        No: idx + 1,
        Catatan: 'Data pendukung — tidak masuk perhitungan nilai rapor',
        'Nama Siswa': sanitizeExcelCell(s.studentName),
        Asesmen: sanitizeExcelCell(a.title),
        Jenis: ASSESSMENT_TYPE_LABELS[a.type],
        Tanggal: sanitizeExcelCell(a.date),
        Nilai: s.finalScore,
        'Umpan Balik': sanitizeExcelCell(s.feedback),
      };
    });
  const wsSup = XLSX.utils.json_to_sheet(supScores);
  wsSup['!cols'] = [
    { wch: 5 },
    { wch: 42 },
    { wch: 28 },
    { wch: 28 },
    { wch: 16 },
    { wch: 12 },
    { wch: 9 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSup, 'DataPendukungFormatif');

  XLSX.writeFile(
    wb,
    `rekap-sumatif-pai-${safeFileSlug(classLabel)}-${safeFileSlug(semester)}-${safeFileSlug(yearName)}.xlsx`
  );
}

export function exportAttitudeDisciplineRecapToExcel(params: {
  rows: IntegratedStudentStage3Row[];
  yearName: string;
  periodLabel: string;
  classLabel: string;
}): void {
  const { rows, yearName, periodLabel, classLabel } = params;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekap Sikap Spiritual, Sosial & Kedisiplinan
  const recapRows = rows.map((r, idx) => ({
    No: idx + 1,
    NIS: sanitizeExcelCell(r.nis),
    NISN: sanitizeExcelCell(r.nisn),
    'Nama Siswa': sanitizeExcelCell(r.studentName),
    Kelas: ROMAN_GRADE[r.grade] || String(r.grade),
    'KI-1 Spiritual': r.attitude.spiritualAverage ?? 'BTD',
    'KI-2 Sosial': r.attitude.socialAverage ?? 'BTD',
    'Jml Bukti Observasi': r.attitude.totalValidObservations,
    'Jml BTD': r.attitude.totalBtdObservations,
    'Rubrik Ketertiban': r.discipline.orderlinessAverage ?? 'BTD',
    'Rubrik Kesepakatan': r.discipline.agreementAverage ?? 'BTD',
    'Indeks Kedisiplinan': r.discipline.overallDisciplineScore ?? 'BTD',
    'Status Kedisiplinan': ATTITUDE_CATEGORY_LABELS[r.discipline.overallDisciplineCategory],
    'Deskripsi Spiritual': sanitizeExcelCell(r.descriptionDraft.spiritualText),
    'Deskripsi Sosial': sanitizeExcelCell(r.descriptionDraft.socialText),
    'Deskripsi Disiplin & Presensi': sanitizeExcelCell(r.descriptionDraft.disciplineText),
  }));
  const wsRecap = XLSX.utils.json_to_sheet(recapRows);
  wsRecap['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 14 },
    { wch: 28 },
    { wch: 7 },
    { wch: 14 },
    { wch: 13 },
    { wch: 18 },
    { wch: 9 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 24 },
    { wch: 44 },
    { wch: 44 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRecap, 'RekapSikapDisiplin');

  // Sheet 2: Rincian Presensi Terpisah (Sakit, Izin Sah, Alpa, Keterlambatan)
  const attRows = rows.map((r, idx) => ({
    No: idx + 1,
    'Nama Siswa': sanitizeExcelCell(r.studentName),
    'Sumber Data':
      r.attendance.source === 'attendance_sessions'
        ? 'Presensi Harian'
        : r.attendance.source === 'discipline_records'
          ? 'Catatan Manual/Impor'
          : 'BTD (Belum Ada Data)',
    Hadir: r.attendance.hasAttendanceData ? r.attendance.hadir : 'BTD',
    Sakit: r.attendance.hasAttendanceData ? r.attendance.sakit : 'BTD',
    'Izin Sah': r.attendance.hasAttendanceData ? r.attendance.izinSah : 'BTD',
    Alpa: r.attendance.hasAttendanceData ? r.attendance.alpa : 'BTD',
    'Keterlambatan (Kali)':
      r.attendance.hasLateData || r.attendance.hasAttendanceData
        ? r.attendance.terlambat
        : 'BTD',
    'Kehadiran Fisik (%)': r.attendance.physicalAttendancePct ?? 'BTD',
    'Kehadiran Sah H+S+I (%)': r.attendance.excusedSafeAttendancePct ?? 'BTD',
    'Catatan Disiplin': sanitizeExcelCell(r.discipline.notes.join(' | ')),
  }));
  const wsAtt = XLSX.utils.json_to_sheet(attRows);
  wsAtt['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 22 },
    { wch: 9 },
    { wch: 9 },
    { wch: 10 },
    { wch: 9 },
    { wch: 18 },
    { wch: 18 },
    { wch: 22 },
    { wch: 40 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAtt, 'RincianPresensi');

  // Sheet 3: Bukti Observasi Faktual
  const obsRows: Array<Record<string, string | number>> = [];
  let seq = 1;
  for (const r of rows) {
    for (const cell of Object.values(r.attitude.aspects)) {
      for (const obs of cell.observations) {
        obsRows.push({
          No: seq++,
          'Nama Siswa': sanitizeExcelCell(r.studentName),
          Tanggal: sanitizeExcelCell(obs.observationDate),
          Domain: obs.aspectType === 'spiritual' ? 'KI-1 Spiritual' : 'KI-2 Sosial',
          Aspek: sanitizeExcelCell(ATTITUDE_ASPECT_MAP[obs.aspectCode].label),
          Status: obs.status === 'btd' ? 'BTD (Belum Ada Data)' : 'Terskor',
          Skor: obs.score ?? 'BTD',
          Indikator: sanitizeExcelCell(obs.indicatorText),
          Konteks: sanitizeExcelCell(obs.context),
          'Bukti Faktual': sanitizeExcelCell(obs.factualEvidence),
          Pengamat: sanitizeExcelCell(obs.observerName),
        });
      }
    }
  }
  const wsObs = XLSX.utils.json_to_sheet(obsRows);
  wsObs['!cols'] = [
    { wch: 5 },
    { wch: 26 },
    { wch: 12 },
    { wch: 15 },
    { wch: 20 },
    { wch: 19 },
    { wch: 7 },
    { wch: 36 },
    { wch: 24 },
    { wch: 46 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsObs, 'BuktiObservasiFaktual');

  XLSX.writeFile(
    wb,
    `rekap-sikap-disiplin-pai-${safeFileSlug(classLabel)}-${safeFileSlug(periodLabel)}-${safeFileSlug(yearName)}.xlsx`
  );
}

export function exportTahfidzHabituationRecapToExcel(params: {
  rows: IntegratedStudentStage4Row[];
  yearName: string;
  periodLabel: string;
  classLabel: string;
}): void {
  const { rows, yearName, periodLabel, classLabel } = params;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekap Terpadu Tahfidz & Pembiasaan
  const recapRows = rows.map((r, idx) => ({
    No: idx + 1,
    NIS: sanitizeExcelCell(r.nis),
    NISN: sanitizeExcelCell(r.nisn),
    'Nama Siswa': sanitizeExcelCell(r.studentName),
    Kelas: ROMAN_GRADE[r.grade] || String(r.grade),
    'Status Data':
      r.dataStatus === 'lengkap'
        ? 'Lengkap'
        : r.dataStatus === 'sebagian'
          ? 'Sebagian'
          : 'BTD',
    'Ayat Unik Lulus': r.quantity.totalEntries > 0 ? r.quantity.uniquePassedVerses : 'BTD',
    'Surah Tuntas': r.quantity.completedSurahNames.length > 0 ? sanitizeExcelCell(r.quantity.completedSurahNames.join(', ')) : '-',
    'Capaian Target (%)': r.quantity.targetCompletionPct ?? 'BTD',
    'Rata-rata Kualitas (0-100)': r.quality.overallAverage100 ?? 'BTD',
    'Predikat Kualitas': r.quality.predicate ? TAHFIDZ_PREDICATE_LABELS[r.quality.predicate] : 'BTD',
    'Antrean Belum Sinkron': r.sync.totalUnsynced,
    'Status Pembiasaan': HABITUATION_STATUS_LABELS[r.habituation.dominantStatus],
    'Frekuensi Pembiasaan': r.habituation.totalFrequency ?? 'BTD',
    'Kualitas Pembiasaan (1-4)': r.habituation.qualityAverage4 ?? 'BTD',
    'Deskripsi Kuantitas Hafalan': sanitizeExcelCell(r.description.tahfidzQuantityText),
    'Deskripsi Kualitas Hafalan': sanitizeExcelCell(r.description.tahfidzQualityText),
    'Deskripsi Pembiasaan': sanitizeExcelCell(r.description.habituationText),
  }));
  const wsRecap = XLSX.utils.json_to_sheet(recapRows);
  wsRecap['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 14 },
    { wch: 28 },
    { wch: 7 },
    { wch: 11 },
    { wch: 15 },
    { wch: 24 },
    { wch: 17 },
    { wch: 22 },
    { wch: 24 },
    { wch: 19 },
    { wch: 22 },
    { wch: 20 },
    { wch: 22 },
    { wch: 46 },
    { wch: 46 },
    { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRecap, 'RekapTahfidzPembiasaan');

  // Sheet 2: Rincian Kuantitas & Kualitas Hafalan (Terpisah)
  const sepRows = rows.map((r, idx) => ({
    No: idx + 1,
    'Nama Siswa': sanitizeExcelCell(r.studentName),
    Kelas: sanitizeExcelCell(r.className),
    'Jml Setoran': r.quantity.setoranCount,
    'Jml Murajaah': r.quantity.murajaahCount,
    'Setoran Lulus': r.quantity.passedSetoranCount,
    'Setoran Ulang': r.quantity.repeatSetoranCount,
    'Ayat Unik Lulus': r.quantity.uniquePassedVerses,
    'Total Ayat Disetor (Mentah)': r.quantity.totalSubmittedVerses,
    'Total Ayat Murajaah': r.quantity.totalMurajaahVerses,
    'Target Ayat': r.quantity.targetVerseCount > 0 ? r.quantity.targetVerseCount : 'BTD',
    'Target Tercapai': r.quantity.targetVerseCount > 0 ? r.quantity.coveredTargetVerses : 'BTD',
    'Persentase Target (%)': r.quantity.targetCompletionPct ?? 'BTD',
    'Kelancaran (0-100)': r.quality.aspects.fluency.avg100 ?? 'BTD',
    'Ketepatan (0-100)': r.quality.aspects.accuracy.avg100 ?? 'BTD',
    'Tajwid (0-100)': r.quality.aspects.tajwid.avg100 ?? 'BTD',
    'Makhraj (0-100)': r.quality.aspects.makhraj.avg100 ?? 'BTD',
    'Adab (0-100)': r.quality.aspects.adab.avg100 ?? 'BTD',
    'Kualitas Setoran': r.quality.setoranAverage100 ?? 'BTD',
    'Kualitas Murajaah': r.quality.murajaahAverage100 ?? 'BTD',
    'Rata-rata Kualitas (0-100)': r.quality.overallAverage100 ?? 'BTD',
    'Rata-rata Kualitas (1-4)': r.quality.overallAverage4 ?? 'BTD',
  }));
  const wsSep = XLSX.utils.json_to_sheet(sepRows);
  wsSep['!cols'] = [
    { wch: 5 },
    { wch: 26 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 13 },
    { wch: 13 },
    { wch: 15 },
    { wch: 24 },
    { wch: 18 },
    { wch: 11 },
    { wch: 14 },
    { wch: 20 },
    { wch: 17 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 13 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSep, 'KuantitasDanKualitas');

  // Sheet 3: Riwayat Setoran Terkonfirmasi dari Jurnal Tahfidz Digital
  const thfRows: Array<Record<string, string | number>> = [];
  let tSeq = 1;
  for (const r of rows) {
    for (const rec of r.records) {
      thfRows.push({
        No: tSeq++,
        'Nama Siswa': sanitizeExcelCell(r.studentName),
        Tanggal: sanitizeExcelCell(rec.date),
        Jenis: TAHFIDZ_ENTRY_LABELS[rec.entryType],
        Surah: sanitizeExcelCell(`${rec.surahNumber}. ${rec.surahName}`),
        'Ayat Mulai': rec.startVerse,
        'Ayat Akhir': rec.endVerse,
        'Jml Ayat': rec.verseCount,
        Kelancaran: rec.fluencyScore,
        Ketepatan: rec.accuracyScore,
        Tajwid: rec.tajwidScore,
        Makhraj: rec.makhrajScore,
        Adab: rec.adabScore,
        'Nilai Rata-rata': rec.averageScore,
        Status: TAHFIDZ_STATUS_LABELS[rec.status],
        Predikat: TAHFIDZ_PREDICATE_LABELS[rec.predicate],
        Penyimak: sanitizeExcelCell(rec.examinerName),
        Catatan: sanitizeExcelCell(rec.notes),
      });
    }
  }
  const wsThf = XLSX.utils.json_to_sheet(thfRows);
  wsThf['!cols'] = [
    { wch: 5 },
    { wch: 26 },
    { wch: 12 },
    { wch: 20 },
    { wch: 18 },
    { wch: 10 },
    { wch: 10 },
    { wch: 9 },
    { wch: 11 },
    { wch: 10 },
    { wch: 8 },
    { wch: 9 },
    { wch: 7 },
    { wch: 14 },
    { wch: 8 },
    { wch: 22 },
    { wch: 20 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsThf, 'RiwayatSetoranTahfidz');

  // Sheet 4: Bukti & Catatan Pembiasaan Keagamaan
  const habRows: Array<Record<string, string | number>> = [];
  let hSeq = 1;
  for (const r of rows) {
    for (const h of r.habituationRecords) {
      habRows.push({
        No: hSeq++,
        'Nama Siswa': sanitizeExcelCell(r.studentName),
        Tanggal: sanitizeExcelCell(h.date),
        Kegiatan: sanitizeExcelCell(h.activityName),
        'Status Partisipasi': HABITUATION_STATUS_LABELS[h.participationStatus],
        Frekuensi: h.frequency,
        'Skor Kualitas (1-4)': h.qualityScore ?? 'BTD',
        Sumber: h.source === 'import' ? 'Impor Excel/CSV' : 'Input Manual',
        'Bukti / Catatan': sanitizeExcelCell(h.notes),
      });
    }
  }
  const wsHab = XLSX.utils.json_to_sheet(habRows);
  wsHab['!cols'] = [
    { wch: 5 },
    { wch: 26 },
    { wch: 12 },
    { wch: 28 },
    { wch: 22 },
    { wch: 10 },
    { wch: 18 },
    { wch: 16 },
    { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(wb, wsHab, 'BuktiPembiasaan');

  XLSX.writeFile(
    wb,
    `rekap-tahfidz-pembiasaan-pai-${safeFileSlug(classLabel)}-${safeFileSlug(periodLabel)}-${safeFileSlug(yearName)}.xlsx`
  );
}

export function exportFinalReportsToExcel(params: {
  rows: FinalReportEngineRow[];
  weights: WeightConfigValues;
  configVersion: number;
  exemptions: GradebookExemption[];
  changeLogs: GradebookChangeLog[];
  yearName: string;
  semester: string;
  classLabel: string;
}): void {
  const {
    rows,
    weights,
    configVersion,
    exemptions,
    changeLogs,
    yearName,
    semester,
    classLabel,
  } = params;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Nilai Akhir Rapor PAI
  const mainRows = rows.map((r, idx) => ({
    No: idx + 1,
    NIS: sanitizeExcelCell(r.student.nis),
    NISN: sanitizeExcelCell(r.student.nisn),
    'Nama Peserta Didik': sanitizeExcelCell(r.student.fullName),
    Kelas: sanitizeExcelCell(r.className),
    'Akademik Sumatif': r.components.academic.score ?? 'BTD',
    'Sikap (KI-1 & KI-2)': r.components.attitude.score ?? 'BTD',
    Kedisiplinan: r.components.discipline.score ?? 'BTD',
    Tahfidz: r.components.tahfidz.score ?? 'BTD',
    Pembiasaan: r.components.habituation.score ?? 'BTD',
    'Skor Mentah': r.calc.finalScoreRaw ?? 'BTD',
    'Nilai Akhir Rapor': r.calc.finalScore ?? 'BTD',
    Predikat: r.calc.predicateCode,
    'Keterangan Predikat': r.calc.predicateLabel,
    Normalisasi: r.calc.wasRenormalized ? 'Ya (Proporsional)' : 'Tidak',
    Status:
      r.status === 'finalized'
        ? 'Final & Terkunci'
        : r.status === 'approved'
          ? 'Disetujui Guru'
          : r.status === 'draft'
            ? 'Draf Tersimpan'
            : 'Belum Disimpan',
    'Disetujui Oleh': sanitizeExcelCell(r.savedReport?.teacherApprovedByName || '-'),
    'Deskripsi Rapor': sanitizeExcelCell(
      r.savedReport?.descriptionApproved || r.suggestedDescription
    ),
  }));
  const wsMain = XLSX.utils.json_to_sheet(mainRows);
  wsMain['!cols'] = [
    { wch: 5 },
    { wch: 13 },
    { wch: 14 },
    { wch: 28 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 13 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
    { wch: 9 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 20 },
    { wch: 56 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMain, 'NilaiAkhirRapor');

  // Sheet 2: Rincian Pembobotan & Rumus
  const formulaRows = rows.map((r, idx) => ({
    No: idx + 1,
    'Nama Peserta Didik': sanitizeExcelCell(r.student.fullName),
    'Konfigurasi Aktif': sanitizeExcelCell(`${weights.presetLabel} (v${configVersion})`),
    'Ringkasan Bobot': sanitizeExcelCell(formatWeightSummary(weights)),
    'Bobot Efektif': sanitizeExcelCell(r.calc.effectiveWeightsSummary),
    'Total Bobot Terpakai (%)': r.calc.totalWeightUsed,
    'Komponen Pengecualian':
      r.calc.exemptComponents.length > 0
        ? sanitizeExcelCell(
            r.calc.exemptComponents.map((k) => COMPONENT_LABELS[k]).join(', ')
          )
        : '-',
    'Komponen Belum Tersedia (BTD)':
      r.calc.missingComponents.length > 0
        ? sanitizeExcelCell(
            r.calc.missingComponents.map((k) => COMPONENT_LABELS[k]).join(', ')
          )
        : '-',
    'Rumus Perhitungan': sanitizeExcelCell(r.calc.formulaText),
  }));
  const wsFormula = XLSX.utils.json_to_sheet(formulaRows);
  wsFormula['!cols'] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 28 },
    { wch: 44 },
    { wch: 42 },
    { wch: 20 },
    { wch: 28 },
    { wch: 30 },
    { wch: 60 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFormula, 'RincianPembobotan');

  // Sheet 3: Pengecualian & Riwayat Perubahan
  const logRows: Array<Record<string, string | number>> = [
    ...exemptions.map((e, idx) => ({
      No: idx + 1,
      Tipe: 'Pengecualian',
      Subjek: sanitizeExcelCell(`${e.studentName} — ${COMPONENT_LABELS[e.component]}`),
      Status: sanitizeExcelCell(`${e.status} (${e.isActive ? 'aktif' : 'nonaktif'})`),
      Aktor: sanitizeExcelCell(e.approvedByName || e.createdBy),
      Alasan: sanitizeExcelCell(e.reason),
      Ringkasan: sanitizeExcelCell(`Berlaku untuk semester ${e.semester}`),
    })),
    ...changeLogs.slice(0, 100).map((log, idx) => ({
      No: exemptions.length + idx + 1,
      Tipe: `Riwayat (${log.entityType})`,
      Subjek: sanitizeExcelCell(log.action),
      Status: sanitizeExcelCell(log.newValue),
      Aktor: sanitizeExcelCell(`${log.actorName} (${log.actorRole})`),
      Alasan: sanitizeExcelCell(log.reason),
      Ringkasan: sanitizeExcelCell(log.summary),
    })),
  ];
  const wsLog = XLSX.utils.json_to_sheet(logRows);
  wsLog['!cols'] = [
    { wch: 5 },
    { wch: 22 },
    { wch: 34 },
    { wch: 26 },
    { wch: 24 },
    { wch: 40 },
    { wch: 46 },
  ];
  XLSX.utils.book_append_sheet(wb, wsLog, 'PengecualianDanRiwayat');

  XLSX.writeFile(
    wb,
    `nilai-akhir-rapor-pai-${safeFileSlug(classLabel)}-${safeFileSlug(semester)}-${safeFileSlug(yearName)}.xlsx`
  );
}

function triggerCsvDownload(fileName: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportStage6PackageToExcel(params: {
  periodScope: ReportPeriodScope;
  semesterRows: FinalReportEngineRow[];
  annualRows: AnnualStudentRecapRow[];
  classComparison: ClassComparisonRow[];
  analytics: FivePillarAnalytics;
  weights: WeightConfigValues;
  configVersion: number;
  schoolName: string;
  npsn: string;
  yearName: string;
  classLabel: string;
}): void {
  const {
    periodScope,
    semesterRows,
    annualRows,
    classComparison,
    analytics,
    weights,
    configVersion,
    schoolName,
    npsn,
    yearName,
    classLabel,
  } = params;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Identitas & Ringkasan Analisis 5 Pilar
  const summaryRows = [
    { Metrik: 'Sekolah', Nilai: sanitizeExcelCell(schoolName), Keterangan: `NPSN ${sanitizeExcelCell(npsn)}` },
    { Metrik: 'Tahun Pelajaran', Nilai: sanitizeExcelCell(yearName), Keterangan: `Periode: ${periodScope}` },
    { Metrik: 'Ruang Lingkup Kelas', Nilai: sanitizeExcelCell(classLabel), Keterangan: `${analytics.totalStudents} peserta didik aktif` },
    { Metrik: 'Konfigurasi Bobot', Nilai: sanitizeExcelCell(`${weights.presetLabel} (v${configVersion})`), Keterangan: sanitizeExcelCell(formatWeightSummary(weights)) },
    { Metrik: 'Batas KKTP', Nilai: weights.kktpThreshold, Keterangan: 'Data BTD tidak pernah diubah menjadi nol' },
    ...([
      analytics.overall,
      analytics.academic,
      analytics.attitude,
      analytics.discipline,
      analytics.tahfidz,
      analytics.habituation,
    ]).map((d) => ({
      Metrik: d.label,
      Nilai: d.mean ?? 'BTD',
      Keterangan: `Median: ${d.median ?? 'BTD'} | Min: ${d.min ?? 'BTD'} | Maks: ${d.max ?? 'BTD'} | Berdata: ${d.count} | BTD: ${d.btdCount} | Tuntas KKTP: ${d.kktpPassRatePct !== null ? `${d.kktpPassRatePct}%` : 'BTD'}`,
    })),
    {
      Metrik: 'Status Penguncian Nilai',
      Nilai: `${analytics.completeness.finalizedCount}/${analytics.totalStudents} Final`,
      Keterangan: `Disetujui: ${analytics.completeness.approvedCount} | Draf: ${analytics.completeness.draftCount} | Belum disimpan: ${analytics.completeness.unrecordedCount}`,
    },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 28 }, { wch: 28 }, { wch: 76 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'RingkasanAnalisis');

  // Sheet 2: Rekap Kelas / Perbandingan
  const clsData = classComparison.map((c, idx) => ({
    No: idx + 1,
    Kelas: sanitizeExcelCell(c.className),
    'Jml Siswa': c.studentCount,
    Terhitung: c.computedCount,
    BTD: c.btdCount,
    'Final & Terkunci': c.finalizedCount,
    'Rerata Akhir': c.averageFinal ?? 'BTD',
    Akademik: c.averageAcademic ?? 'BTD',
    Sikap: c.averageAttitude ?? 'BTD',
    Kedisiplinan: c.averageDiscipline ?? 'BTD',
    Tahfidz: c.averageTahfidz ?? 'BTD',
    Pembiasaan: c.averageHabituation ?? 'BTD',
    'Ketuntasan KKTP (%)': c.kktpPassRatePct ?? 'BTD',
  }));
  const wsCls = XLSX.utils.json_to_sheet(clsData);
  wsCls['!cols'] = [
    { wch: 5 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 7 }, { wch: 16 },
    { wch: 13 }, { wch: 11 }, { wch: 10 }, { wch: 13 }, { wch: 10 }, { wch: 12 }, { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCls, 'RekapPerKelas');

  // Sheet 3: Rekap Semester atau Tahunan
  if (periodScope === 'tahunan') {
    const annData = annualRows.map((r, idx) => ({
      No: idx + 1,
      NIS: sanitizeExcelCell(r.student.nis),
      NISN: sanitizeExcelCell(r.student.nisn),
      'Nama Peserta Didik': sanitizeExcelCell(r.student.fullName),
      Kelas: sanitizeExcelCell(r.className),
      'Nilai Ganjil': r.ganjilScore ?? 'BTD',
      'Nilai Genap': r.genapScore ?? 'BTD',
      'Rerata Tahunan': r.annualAverage ?? 'BTD',
      Predikat: r.annualPredicateCode,
      'Perubahan G→G': r.progressionDelta ?? 'BTD',
      'Akademik (Thn)': r.componentAverages.academic ?? 'BTD',
      'Sikap (Thn)': r.componentAverages.attitude ?? 'BTD',
      'Disiplin (Thn)': r.componentAverages.discipline ?? 'BTD',
      'Tahfidz (Thn)': r.componentAverages.tahfidz ?? 'BTD',
      'Pembiasaan (Thn)': r.componentAverages.habituation ?? 'BTD',
      'Status Kunci': r.bothFinalized ? 'Final Keduanya' : 'Sebagian/Terbuka',
      'Deskripsi Tahunan': sanitizeExcelCell(r.annualDescription),
    }));
    const wsAnn = XLSX.utils.json_to_sheet(annData);
    wsAnn['!cols'] = [
      { wch: 5 }, { wch: 12 }, { wch: 14 }, { wch: 26 }, { wch: 12 },
      { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 9 }, { wch: 14 },
      { wch: 14 }, { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 16 },
      { wch: 18 }, { wch: 58 },
    ];
    XLSX.utils.book_append_sheet(wb, wsAnn, 'RekapTahunan');
  } else {
    const semData = semesterRows.map((r, idx) => ({
      No: idx + 1,
      NIS: sanitizeExcelCell(r.student.nis),
      NISN: sanitizeExcelCell(r.student.nisn),
      'Nama Peserta Didik': sanitizeExcelCell(r.student.fullName),
      Kelas: sanitizeExcelCell(r.className),
      Akademik: r.components.academic.score ?? 'BTD',
      Sikap: r.components.attitude.score ?? 'BTD',
      Kedisiplinan: r.components.discipline.score ?? 'BTD',
      Tahfidz: r.components.tahfidz.score ?? 'BTD',
      Pembiasaan: r.components.habituation.score ?? 'BTD',
      'Nilai Akhir': r.calc.finalScore ?? 'BTD',
      Predikat: r.calc.predicateCode,
      Status:
        r.status === 'finalized'
          ? 'Final & Terkunci'
          : r.status === 'approved'
            ? 'Disetujui Guru'
            : r.status === 'draft'
              ? 'Draf'
              : 'Belum Disimpan',
      Deskripsi: sanitizeExcelCell(
        r.savedReport?.descriptionApproved || r.suggestedDescription
      ),
    }));
    const wsSem = XLSX.utils.json_to_sheet(semData);
    wsSem['!cols'] = [
      { wch: 5 }, { wch: 12 }, { wch: 14 }, { wch: 26 }, { wch: 12 },
      { wch: 11 }, { wch: 10 }, { wch: 13 }, { wch: 10 }, { wch: 12 },
      { wch: 12 }, { wch: 9 }, { wch: 16 }, { wch: 58 },
    ];
    XLSX.utils.book_append_sheet(wb, wsSem, 'RekapSemester');
  }

  // Sheet 4: Jejak Sumber Nilai (Traceability Audit)
  const traceRows: Array<Record<string, string | number>> = [];
  let seq = 1;
  for (const r of semesterRows) {
    const trace = buildStudentSourceTraceability(r);
    for (const item of trace.items) {
      traceRows.push({
        No: seq++,
        'Kode Verifikasi': trace.traceHashCode,
        'Nama Peserta Didik': sanitizeExcelCell(r.student.fullName),
        Kelas: sanitizeExcelCell(r.className),
        Komponen: item.label,
        'Modul Sumber': item.sourceModule,
        'Jml Bukti': item.recordCount,
        'Skor (0-100)': item.score ?? 'BTD',
        'Bobot Awal (%)': item.configuredWeight,
        'Bobot Efektif (%)': item.isExempt ? 'Pengecualian' : item.effectiveWeight,
        Kontribusi: item.contribution ?? 'BTD',
        Keterangan: sanitizeExcelCell(item.isExempt ? `Dikecualikan: ${item.exemptionReason}` : item.evidenceSummary),
      });
    }
  }
  const wsTrace = XLSX.utils.json_to_sheet(traceRows);
  wsTrace['!cols'] = [
    { wch: 5 }, { wch: 16 }, { wch: 26 }, { wch: 12 }, { wch: 22 }, { wch: 36 },
    { wch: 10 }, { wch: 12 }, { wch: 14 }, { wch: 16 }, { wch: 11 }, { wch: 48 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTrace, 'JejakSumberNilai');

  XLSX.writeFile(
    wb,
    `laporan-gradebook-pai-${safeFileSlug(periodScope)}-${safeFileSlug(classLabel)}-${safeFileSlug(yearName)}.xlsx`
  );
}

export function exportStage6Csv(params: {
  periodScope: ReportPeriodScope;
  semesterRows: FinalReportEngineRow[];
  annualRows: AnnualStudentRecapRow[];
  yearName: string;
  classLabel: string;
}): void {
  const { periodScope, semesterRows, annualRows, yearName, classLabel } = params;
  if (periodScope === 'tahunan') {
    const csv = buildCsvContent(
      [
        'No', 'NIS', 'NISN', 'Nama Peserta Didik', 'Kelas',
        'Nilai Ganjil', 'Nilai Genap', 'Rerata Tahunan', 'Predikat',
        'Perubahan', 'Status Kunci', 'Deskripsi Tahunan',
      ],
      annualRows.map((r, i) => [
        i + 1,
        r.student.nis,
        r.student.nisn,
        r.student.fullName,
        r.className,
        r.ganjilScore,
        r.genapScore,
        r.annualAverage,
        r.annualPredicateCode,
        r.progressionDelta,
        r.bothFinalized ? 'Final Keduanya' : 'Sebagian/Terbuka',
        r.annualDescription,
      ]),
      sanitizeExcelCell
    );
    triggerCsvDownload(
      `laporan-tahunan-pai-${safeFileSlug(classLabel)}-${safeFileSlug(yearName)}.csv`,
      csv
    );
    return;
  }

  const csv = buildCsvContent(
    [
      'No', 'NIS', 'NISN', 'Nama Peserta Didik', 'Kelas',
      'Akademik', 'Sikap', 'Kedisiplinan', 'Tahfidz', 'Pembiasaan',
      'Nilai Akhir', 'Predikat', 'Normalisasi', 'Status', 'Kode Verifikasi', 'Deskripsi',
    ],
    semesterRows.map((r, i) => {
      const trace = buildStudentSourceTraceability(r);
      return [
        i + 1,
        r.student.nis,
        r.student.nisn,
        r.student.fullName,
        r.className,
        r.components.academic.score,
        r.components.attitude.score,
        r.components.discipline.score,
        r.components.tahfidz.score,
        r.components.habituation.score,
        r.calc.finalScore,
        r.calc.predicateCode,
        r.calc.wasRenormalized ? 'Ya' : 'Tidak',
        r.status,
        trace.traceHashCode,
        r.savedReport?.descriptionApproved || r.suggestedDescription,
      ];
    }),
    sanitizeExcelCell
  );
  triggerCsvDownload(
    `laporan-${safeFileSlug(periodScope)}-pai-${safeFileSlug(classLabel)}-${safeFileSlug(yearName)}.csv`,
    csv
  );
}


