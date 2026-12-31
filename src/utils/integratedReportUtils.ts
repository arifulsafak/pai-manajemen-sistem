import { detectLabelingTerms } from './attitudeUtils';
import { SKL_CATEGORY_META } from './mutabaahAnalysisUtils';
import {
  isHomeObservationSource,
  isSchoolObservationSource,
} from './mutabaahHomeUtils';
import { deduplicateActiveMutabaahRecords } from './mutabaahRecapUtils';
import {
  computeNormalizedScore,
  computeStudentSummativeSummary,
  getAcademicPredicate,
  isSummativeAssessment,
  isUnlinkedTpId,
  roundTo,
} from './summativeGradeUtils';
import { getSurahMeta } from './quranSurahs';
import {
  getUniqueVerifiedVerseKeys,
  isTargetActive,
} from './tahfidzProgramUtils';
import {
  countCoveredTargetVerses,
  countUniqueTargetVerses,
} from './tahfidzUtils';
import type {
  Assessment,
  FinalPredicateCode,
  GradebookFinalReport,
  IntegratedAcademicSource,
  IntegratedReport,
  IntegratedReportSklCode,
  IntegratedReportStatus,
  LearningObjective,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahPortfolioItem,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahSklAssessment,
  PersistedIntegratedReportStatus,
  Score,
  SemesterType,
  Student,
  TahfidzRecord,
  TahfidzTarget,
} from '../types';

// ------------------------------------------------------------------
// Deterministic IDs & Labels
// ------------------------------------------------------------------
export function makeIntegratedReportId(
  academicYearId: string,
  semester: SemesterType,
  studentId: string
): string {
  const clean = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  return `ir-${clean(academicYearId)}-${semester}-${clean(studentId)}`.slice(0, 128);
}

export const INTEGRATED_REPORT_STATUS_META: Record<
  IntegratedReportStatus,
  { label: string; shortLabel: string; className: string }
> = {
  belum_dibuat: {
    label: 'Belum Dibuat',
    shortLabel: 'Belum Dibuat',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  draf: {
    label: 'Draf',
    shortLabel: 'Draf',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  menunggu_pemeriksaan: {
    label: 'Menunggu Pemeriksaan',
    shortLabel: 'Pemeriksaan',
    className: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  disetujui: {
    label: 'Disetujui Guru',
    shortLabel: 'Disetujui',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  diterbitkan: {
    label: 'Diterbitkan',
    shortLabel: 'Terbit',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
  },
  direvisi: {
    label: 'Perlu Revisi',
    shortLabel: 'Direvisi',
    className: 'bg-amber-50 text-amber-900 border-amber-300',
  },
};

export const ACADEMIC_SOURCE_LABELS: Record<IntegratedAcademicSource, string> = {
  gradebook_final: 'Rapor Akhir Resmi Gradebook',
  sumatif_live: 'Asesmen Sumatif Semester (Rumus Resmi)',
  belum_dinilai: 'Belum Ada Nilai Akademik',
};

// ------------------------------------------------------------------
// Strict Status Transition Validator (NO auto-publish without approval)
// ------------------------------------------------------------------
export interface TransitionValidation {
  allowed: boolean;
  error?: string;
}

export function validateReportStatusTransition(params: {
  from: IntegratedReportStatus;
  to: PersistedIntegratedReportStatus;
  reason?: string;
  academicDescriptionFinal?: string;
  mutabaahDescriptionFinal?: string;
}): TransitionValidation {
  const { from, to, reason = '', academicDescriptionFinal = '', mutabaahDescriptionFinal = '' } =
    params;
  const cleanReason = reason.trim();

  if (from === 'belum_dibuat') {
    if (to === 'draf' || to === 'menunggu_pemeriksaan') {
      return { allowed: true };
    }
    return {
      allowed: false,
      error: 'Rapor baru harus disimpan sebagai draf atau dikirim untuk pemeriksaan terlebih dahulu.',
    };
  }

  if (to === 'diterbitkan') {
    if (from !== 'disetujui') {
      return {
        allowed: false,
        error: 'Rapor tidak dapat diterbitkan sebelum disetujui oleh guru.',
      };
    }
    return { allowed: true };
  }

  if (to === 'disetujui') {
    if (from !== 'draf' && from !== 'menunggu_pemeriksaan' && from !== 'direvisi') {
      return {
        allowed: false,
        error: `Status "${from}" tidak dapat langsung disetujui.`,
      };
    }
    if (academicDescriptionFinal.trim().length < 10) {
      return {
        allowed: false,
        error: 'Deskripsi akademik akhir minimal 10 karakter sebelum disetujui.',
      };
    }
    if (mutabaahDescriptionFinal.trim().length < 10) {
      return {
        allowed: false,
        error: 'Deskripsi Mutaba\'ah akhir minimal 10 karakter sebelum disetujui.',
      };
    }
    return { allowed: true };
  }

  if (from === 'disetujui' && (to === 'direvisi' || to === 'draf')) {
    if (cleanReason.length < 3) {
      return {
        allowed: false,
        error: 'Alasan pembatalan persetujuan wajib diisi (minimal 3 karakter).',
      };
    }
    return { allowed: true };
  }

  if (from === 'diterbitkan') {
    if (to === 'direvisi') {
      if (cleanReason.length < 3) {
        return {
          allowed: false,
          error: 'Alasan revisi rapor yang sudah terbit wajib diisi (minimal 3 karakter).',
        };
      }
      return { allowed: true };
    }
    return {
      allowed: false,
      error: 'Rapor yang sudah diterbitkan hanya dapat diubah melalui alur revisi dengan alasan.',
    };
  }

  if (to === 'draf' || to === 'menunggu_pemeriksaan') {
    return { allowed: true };
  }

  return { allowed: false, error: `Transisi status dari ${from} ke ${to} tidak diizinkan.` };
}

// ------------------------------------------------------------------
// Section 1: Pure Academic Snapshot (ZERO Mutaba'ah mixing!)
// ------------------------------------------------------------------
export interface AcademicSnapshot {
  academicSource: IntegratedAcademicSource;
  academicFinalScore: number | null;
  academicPredicateCode: FinalPredicateCode;
  academicPredicateLabel: string;
  academicKktpThreshold: number;
  academicMasteredTps: string[];
  academicStrengtheningTps: string[];
  academicEvidenceSummary: string;
  suggestedDescription: string;
  suggestedFollowUp: string;
  labelingWarnings: string[];
}

export function buildAcademicSnapshot(params: {
  student: Student;
  semester: SemesterType;
  kktpThreshold?: number;
  gradebookFinalReport?: GradebookFinalReport | null;
  learningObjectives: LearningObjective[];
  assessments: Assessment[];
  scores: Score[];
}): AcademicSnapshot {
  const {
    student,
    semester,
    kktpThreshold = 75,
    gradebookFinalReport,
    learningObjectives,
    assessments,
    scores,
  } = params;

  const tpMap = new Map(learningObjectives.map((tp) => [tp.id, tp]));

  // Extract TP mastery evidence strictly from summative/praktik/proyek assessments
  const summativeAssessments = assessments.filter(
    (a) =>
      a.classId === student.currentClassId &&
      a.semester === semester &&
      isSummativeAssessment(a)
  );
  const scoreByAsm = new Map(
    scores
      .filter((s) => s.studentId === student.id)
      .map((s) => [s.assessmentId, s])
  );

  const tpAgg = new Map<string, { tp: LearningObjective; scores: number[]; kktp: number }>();
  let scoredSummativeCount = 0;

  for (const asm of summativeAssessments) {
    const sc = scoreByAsm.get(asm.id);
    if (!sc) continue;
    scoredSummativeCount += 1;
    if (isUnlinkedTpId(asm.learningObjectiveId)) continue;
    const tp = tpMap.get(asm.learningObjectiveId);
    if (!tp) continue;
    const norm = computeNormalizedScore(sc.finalScore, asm.maxScore);
    if (!tpAgg.has(tp.id)) {
      tpAgg.set(tp.id, { tp, scores: [], kktp: asm.kktpScore || kktpThreshold });
    }
    tpAgg.get(tp.id)!.scores.push(norm);
  }

  const masteredTps: string[] = [];
  const strengtheningTps: string[] = [];
  for (const entry of tpAgg.values()) {
    const avg = roundTo(
      entry.scores.reduce((sum, v) => sum + v, 0) / entry.scores.length,
      1
    );
    const shortDesc = entry.tp.description.trim().slice(0, 120);
    const label = `${entry.tp.code} (${entry.tp.element}) — ${shortDesc} [skor ${avg}]`;
    if (avg >= entry.kktp) {
      masteredTps.push(label);
    } else {
      strengtheningTps.push(label);
    }
  }

  // Reuse official Gradebook final report ONLY if finalized/approved and numeric
  const useOfficialGradebook = Boolean(
    gradebookFinalReport &&
      (gradebookFinalReport.status === 'finalized' ||
        gradebookFinalReport.status === 'approved') &&
      gradebookFinalReport.finalScore !== null &&
      Number.isFinite(gradebookFinalReport.finalScore)
  );

  let academicSource: IntegratedAcademicSource = 'belum_dinilai';
  let finalScore: number | null = null;
  let predicate = getAcademicPredicate(null);
  let evidenceSummary = 'Belum ada bukti asesmen sumatif yang tercatat pada semester ini.';

  if (useOfficialGradebook && gradebookFinalReport) {
    academicSource = 'gradebook_final';
    finalScore = gradebookFinalReport.finalScore;
    predicate = {
      code: gradebookFinalReport.predicateCode,
      label: gradebookFinalReport.predicateLabel,
    };
    evidenceSummary = `Menggunakan nilai akhir resmi Gradebook (${gradebookFinalReport.weightSummary || 'Rumus Sekolah'}, status: ${
      gradebookFinalReport.status === 'finalized' ? 'final' : 'disetujui'
    })${scoredSummativeCount > 0 ? `; ${scoredSummativeCount} bukti sumatif ditautkan` : ''}.`;
  } else {
    // Reuse official Stage 2 summative weighted calculation (strictly excluding formative/mutaba'ah)
    const live = computeStudentSummativeSummary([student], assessments, scores, {
      classId: student.currentClassId,
      semester,
    });
    const row = live.rows[0];
    if (row && row.weightedAverage !== null && Number.isFinite(row.weightedAverage)) {
      academicSource = 'sumatif_live';
      finalScore = Math.round(row.weightedAverage);
      predicate = getAcademicPredicate(finalScore);
      evidenceSummary = `Dihitung dari ${row.completedSummativeCount} asesmen sumatif/praktik/proyek berbobot (rerata ${row.weightedAverage.toFixed(1)}, dibulatkan ${finalScore}).`;
    }
  }

  const draft = generateAcademicDescriptionDraft({
    studentName: student.fullName,
    finalScore,
    predicateLabel: predicate.label,
    kktpThreshold,
    masteredTps: masteredTps.slice(0, 20),
    strengtheningTps: strengtheningTps.slice(0, 20),
    evidenceSummary,
    academicSource,
  });

  return {
    academicSource,
    academicFinalScore: finalScore,
    academicPredicateCode: predicate.code,
    academicPredicateLabel: predicate.label,
    academicKktpThreshold: kktpThreshold,
    academicMasteredTps: masteredTps.slice(0, 20),
    academicStrengtheningTps: strengtheningTps.slice(0, 20),
    academicEvidenceSummary: evidenceSummary,
    suggestedDescription: draft.description,
    suggestedFollowUp: draft.followUp,
    labelingWarnings: draft.labelingWarnings,
  };
}

export function generateAcademicDescriptionDraft(params: {
  studentName: string;
  finalScore: number | null;
  predicateLabel: string;
  kktpThreshold: number;
  masteredTps: string[];
  strengtheningTps: string[];
  evidenceSummary: string;
  academicSource: IntegratedAcademicSource;
}): { description: string; followUp: string; labelingWarnings: string[] } {
  const {
    studentName,
    finalScore,
    predicateLabel,
    kktpThreshold,
    masteredTps,
    strengtheningTps,
    academicSource,
  } = params;

  if (academicSource === 'belum_dinilai' || finalScore === null) {
    return {
      description: `Belum tersedia bukti asesmen sumatif yang memadai untuk menyusun capaian akademik PAI ananda ${studentName} pada semester ini.`,
      followUp:
        'Lakukan asesmen sumatif sesuai Tujuan Pembelajaran (TP) yang telah dipelajari sebelum menetapkan nilai akhir akademik.',
      labelingWarnings: [],
    };
  }

  const parts: string[] = [];
  const attainment =
    finalScore >= kktpThreshold
      ? `telah memenuhi kriteria ketercapaian tujuan pembelajaran (KKTP ${kktpThreshold})`
      : `sedang berproses menuju ketercapaian tujuan pembelajaran (KKTP ${kktpThreshold})`;

  parts.push(
    `Pada mata pelajaran Pendidikan Agama Islam, ananda ${studentName} memperoleh capaian akhir akademik ${finalScore} (${predicateLabel}) dan ${attainment}.`
  );

  if (masteredTps.length > 0) {
    const cleanLabels = masteredTps
      .slice(0, 3)
      .map((t) => t.split(' [skor')[0].trim());
    parts.push(
      `Ananda menunjukkan penguasaan yang baik pada tujuan pembelajaran ${cleanLabels.join('; ')}.`
    );
  }

  if (strengtheningTps.length > 0) {
    const cleanNeed = strengtheningTps
      .slice(0, 3)
      .map((t) => t.split(' [skor')[0].trim());
    parts.push(
      `Penguatan bertahap masih diperlukan pada materi ${cleanNeed.join('; ')} melalui latihan terarah dan umpan balik berkala.`
    );
  } else if (finalScore >= kktpThreshold) {
    parts.push(
      'Ananda dapat diberikan tantangan pengayaan kontekstual untuk memperdalam pemahaman materi PAI.'
    );
  }

  const description = parts.join(' ').trim();
  const followUp =
    strengtheningTps.length > 0
      ? `Pendampingan dan penguatan konsep pada ${strengtheningTps
          .slice(0, 2)
          .map((t) => t.split(' — ')[0].trim())
          .join(', ')} dengan metode latihan bertahap serta evaluasi ulang terjadwal.`
      : finalScore >= kktpThreshold
      ? 'Pengayaan literasi Al-Qur\'an, penerapan materi dalam kehidupan sehari-hari, dan penugasan proyek kecil sesuai fase belajar.'
      : 'Review materi inti bersama guru secara terstruktur sebelum asesmen lanjutan.';

  return {
    description,
    followUp,
    labelingWarnings: detectLabelingTerms(description),
  };
}

// ------------------------------------------------------------------
// Section 2: Pure Mutaba'ah Snapshot (Strictly 3 Separated Sources)
// ------------------------------------------------------------------
export const MIN_RECORDS_FOR_SUFFICIENT_MUTABAAH = 6;

export interface MutabaahReportSnapshot {
  mutabaahDataSufficient: boolean;
  mutabaahDataWarning: string;
  mutabaahSklCategory: IntegratedReportSklCode;
  mutabaahSklLabel: string;
  mutabaahHomeCount: number;
  mutabaahSchoolCount: number;
  mutabaahReflectionCount: number;
  mutabaahVerifiedReportCount: number;
  mutabaahPortfolioCount: number;
  mutabaahAspectsSummary: string;
  mutabaahHomeInfoText: string;
  mutabaahSchoolObsText: string;
  mutabaahReflectionText: string;
  suggestedDescription: string;
  suggestedStrengtheningAreas: string;
  suggestedCoachingRecommendation: string;
  labelingWarnings: string[];
}

export function buildMutabaahReportSnapshot(params: {
  student: Student;
  semester: SemesterType;
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  reflections: MutabaahReflection[];
  portfolioItems: MutabaahPortfolioItem[];
  sklAssessment?: MutabaahSklAssessment | null;
}): MutabaahReportSnapshot {
  const {
    student,
    semester,
    indicators,
    records,
    homeReports,
    reflections,
    portfolioItems,
    sklAssessment,
  } = params;

  const activeRecords = deduplicateActiveMutabaahRecords(
    records.filter((r) => r.studentId === student.id && r.semester === semester)
  );
  const homeRecords = activeRecords.filter((r) => isHomeObservationSource(r.observationSource));
  const schoolRecords = activeRecords.filter((r) => isSchoolObservationSource(r.observationSource));

  const studentReports = homeReports.filter(
    (r) => r.studentId === student.id && r.semester === semester
  );
  const verifiedReports = studentReports.filter((r) => r.status === 'terverifikasi');

  const studentReflections = reflections
    .filter((r) => r.studentId === student.id && r.semester === semester)
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart));

  const studentPortfolio = portfolioItems.filter(
    (p) => p.studentId === student.id && p.semester === semester && !p.isArchived
  );

  const countCodes = (list: MutabaahRecord[]) => ({
    total: list.length,
    m: list.filter((r) => r.achievementCode === 'M').length,
    b: list.filter((r) => r.achievementCode === 'B').length,
    belum: list.filter((r) => r.achievementCode === 'BELUM').length,
  });

  const homeStats = countCodes(homeRecords);
  const schoolStats = countCodes(schoolRecords);
  const totalMonitored = homeStats.total + schoolStats.total;
  const mutabaahDataSufficient = totalMonitored >= MIN_RECORDS_FOR_SUFFICIENT_MUTABAAH;
  const mutabaahDataWarning = mutabaahDataSufficient
    ? ''
    : totalMonitored === 0
    ? 'Data pemantauan Mutaba\'ah belum tersedia pada semester ini. Diperlukan pengamatan tambahan dan jangan menyimpulkan kebiasaan anak dari ketiadaan laporan.'
    : `Data pemantauan masih terbatas (${totalMonitored} catatan dari ambang ${MIN_RECORDS_FOR_SUFFICIENT_MUTABAAH}). Diperlukan pengamatan tambahan sebelum menarik kesimpulan perkembangan pembiasaan.`;

  // Aspect coverage summary
  const byAspect = new Map<string, { label: string; m: number; b: number; belum: number }>();
  const indicatorMap = new Map(indicators.map((i) => [i.id, i]));
  for (const r of activeRecords) {
    const label = r.indicatorLabel || indicatorMap.get(r.indicatorId)?.label || 'Indikator';
    if (!byAspect.has(r.indicatorId)) {
      byAspect.set(r.indicatorId, { label, m: 0, b: 0, belum: 0 });
    }
    const row = byAspect.get(r.indicatorId)!;
    if (r.achievementCode === 'M') row.m += 1;
    else if (r.achievementCode === 'B') row.b += 1;
    else row.belum += 1;
  }

  const aspectRows = Array.from(byAspect.values());
  const aspectsSummary =
    aspectRows.length > 0
      ? aspectRows
          .slice(0, 8)
          .map((a) => `${a.label}: ${a.m} M, ${a.b} B, ${a.belum} –`)
          .join('; ')
      : 'Belum ada aspek pembiasaan yang terpantau.';

  const needSupportAspects = aspectRows
    .filter((a) => a.b + a.belum > a.m)
    .map((a) => a.label);

  // Source 1: Informasi Orang Tua / Rumah
  const parentNotes = studentReports
    .map((r) => r.summaryNotes.trim())
    .filter(Boolean)
    .slice(0, 2);
  const homeInfoText =
    homeStats.total > 0 || studentReports.length > 0
      ? `Berdasarkan ${studentReports.length} laporan rumah (${verifiedReports.length} terverifikasi) dengan ${homeStats.total} catatan terpantau (${homeStats.m} Mandiri, ${homeStats.b} Bimbingan, ${homeStats.belum} Belum terlaksana).${
          parentNotes.length > 0 ? ` Catatan orang tua: "${parentNotes.join(' | ')}".` : ''
        }`
      : 'Belum ada informasi monitoring rumah yang masuk pada semester ini.';

  // Source 2: Pengamatan Guru / Sekolah
  const schoolObsText =
    schoolStats.total > 0
      ? `Berdasarkan ${schoolStats.total} pengamatan guru di sekolah (${schoolStats.m} Mandiri, ${schoolStats.b} Bimbingan, ${schoolStats.belum} Belum terlaksana).`
      : 'Belum ada catatan pengamatan langsung di sekolah pada semester ini.';

  // Source 3: Refleksi Peserta Didik
  const latestRef = studentReflections[0];
  const reflectionText = latestRef
    ? `Dari ${studentReflections.length} refleksi tercatat; refleksi terbaru menyebutkan kebaikan "${
        latestRef.goodHabit.trim() || '-'
      }", hal yang ingin diperbaiki "${
        latestRef.needsImprovement.trim() || '-'
      }", dan langkah berikutnya "${latestRef.nextWeekStep.trim() || '-'}".`
    : 'Belum ada catatan refleksi peserta didik pada semester ini.';

  const sklCat: IntegratedReportSklCode = sklAssessment?.finalCategory || 'belum_ditetapkan';
  const sklLabel =
    sklCat === 'belum_ditetapkan'
      ? 'Belum Ditetapkan Guru'
      : `${sklCat} — ${SKL_CATEGORY_META[sklCat].label}`;

  const draft = generateMutabaahDescriptionDraft({
    studentName: student.fullName,
    dataSufficient: mutabaahDataSufficient,
    homeInfoText,
    schoolObsText,
    reflectionText,
    sklCategory: sklCat,
    sklLabel,
    sklRationale: sklAssessment?.teacherRationale || '',
    needSupportAspects,
    portfolioCount: studentPortfolio.length,
  });

  return {
    mutabaahDataSufficient,
    mutabaahDataWarning,
    mutabaahSklCategory: sklCat,
    mutabaahSklLabel: sklLabel,
    mutabaahHomeCount: homeStats.total,
    mutabaahSchoolCount: schoolStats.total,
    mutabaahReflectionCount: studentReflections.length,
    mutabaahVerifiedReportCount: verifiedReports.length,
    mutabaahPortfolioCount: studentPortfolio.length,
    mutabaahAspectsSummary: aspectsSummary.slice(0, 800),
    mutabaahHomeInfoText: homeInfoText.slice(0, 1000),
    mutabaahSchoolObsText: schoolObsText.slice(0, 1000),
    mutabaahReflectionText: reflectionText.slice(0, 1000),
    suggestedDescription: draft.description,
    suggestedStrengtheningAreas: draft.strengtheningAreas,
    suggestedCoachingRecommendation: draft.coachingRecommendation,
    labelingWarnings: draft.labelingWarnings,
  };
}

export function generateMutabaahDescriptionDraft(params: {
  studentName: string;
  dataSufficient: boolean;
  homeInfoText: string;
  schoolObsText: string;
  reflectionText: string;
  sklCategory: IntegratedReportSklCode;
  sklLabel: string;
  sklRationale: string;
  needSupportAspects: string[];
  portfolioCount: number;
}): {
  description: string;
  strengtheningAreas: string;
  coachingRecommendation: string;
  labelingWarnings: string[];
} {
  const {
    studentName,
    dataSufficient,
    homeInfoText,
    schoolObsText,
    reflectionText,
    sklCategory,
    sklLabel,
    sklRationale,
    needSupportAspects,
    portfolioCount,
  } = params;

  const sections: string[] = [];

  if (!dataSufficient) {
    sections.push(
      `Data pemantauan pembiasaan ananda ${studentName} pada semester ini masih belum memadai sehingga tidak digunakan untuk menyimpulkan kualitas ibadah atau karakter secara menyeluruh; diperlukan pengamatan tambahan.`
    );
  } else {
    sections.push(
      `Perkembangan pembiasaan (Mutaba'ah) ananda ${studentName} disajikan terpisah dari nilai akademik berdasarkan tiga sumber informasi:`
    );
  }

  sections.push(`(1) Informasi Orang Tua: ${homeInfoText}`);
  sections.push(`(2) Pengamatan Guru: ${schoolObsText}`);
  sections.push(`(3) Refleksi Peserta Didik: ${reflectionText}`);

  if (sklCategory !== 'belum_ditetapkan') {
    sections.push(
      `Penetapan guru untuk capaian perkembangan SKL: ${sklLabel}${
        sklRationale.trim() ? ` (${sklRationale.trim().slice(0, 220)})` : ''
      }.`
    );
  } else {
    sections.push('Kategori perkembangan SKL masih menunggu penetapan profesional guru.');
  }

  if (portfolioCount > 0) {
    sections.push(`Tersedia ${portfolioCount} bukti pendukung pada portofolio Mutaba'ah.`);
  }

  const description = sections.join(' ').trim();
  const strengtheningAreas =
    needSupportAspects.length > 0
      ? `Pembiasaan yang masih memerlukan penguatan bertahap: ${needSupportAspects.slice(0, 4).join(', ')}.`
      : dataSufficient
      ? 'Pertahankan konsistensi pembiasaan yang sudah berjalan baik di rumah dan sekolah.'
      : 'Melengkapi pemantauan harian di rumah maupun pengamatan guru di sekolah.';

  const coachingRecommendation = !dataSufficient
    ? 'Perkuat koordinasi dengan orang tua/wali melalui pengisian Kartu Mutaba\'ah atau Portal Keluarga agar gambaran perkembangan lebih utuh.'
    : needSupportAspects.length > 0
    ? `Lanjutkan pendampingan positif di rumah dan sekolah dengan pengingat ringan yang konsisten pada aspek ${needSupportAspects.slice(0, 2).join(' dan ')}.`
    : 'Terus berikan apresiasi atas kemandirian ananda serta jaga sinergi pengamatan antara orang tua dan guru.';

  return {
    description,
    strengtheningAreas,
    coachingRecommendation,
    labelingWarnings: detectLabelingTerms(description),
  };
}

// ------------------------------------------------------------------
// Section 3: Pure Tahfidz Snapshot (Verified Only, Separated from Academic)
// ------------------------------------------------------------------
export interface TahfidzReportSnapshot {
  tahfidzDataAvailable: boolean;
  tahfidzVerifiedVerseCount: number;
  tahfidzCompletedSurahCount: number;
  tahfidzCompletedSurahLabels: string[];
  tahfidzNewSetoranCount: number;
  tahfidzMurajaahCount: number;
  tahfidzRepeatCount: number;
  tahfidzTargetVerseCount: number;
  tahfidzTargetCoveredCount: number;
  tahfidzAverageScore: number | null;
  tahfidzQualitySummary: string;
  suggestedNotes: string;
  suggestedRecommendation: string;
  labelingWarnings: string[];
}

export function buildTahfidzReportSnapshot(params: {
  student: Student;
  semester: SemesterType;
  records: TahfidzRecord[];
  targets: TahfidzTarget[];
}): TahfidzReportSnapshot {
  const { student, semester, records, targets } = params;

  const studentRecords = records
    .filter((r) => r.studentId === student.id && r.semester === semester)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

  const studentTargets = targets.filter(
    (t) =>
      isTargetActive(t) &&
      t.semester === semester &&
      ((t.scope === 'student' && t.studentId === student.id) ||
        (t.scope === 'class' && t.classId === student.currentClassId))
  );

  // Strictly count ONLY verified setoran (status === 'lulus')
  const verifiedVerseKeys = getUniqueVerifiedVerseKeys(studentRecords);
  const tahfidzVerifiedVerseCount = verifiedVerseKeys.size;

  // Completed surah ONLY when ALL verses 1..meta.totalVerses are verified
  const touchedSurahNums = Array.from(
    new Set(
      studentRecords
        .filter((r) => r.entryType === 'setoran' && r.status === 'lulus')
        .map((r) => r.surahNumber)
    )
  ).sort((a, b) => a - b);

  const completedSurahLabels: string[] = [];
  for (const sNum of touchedSurahNums) {
    const meta = getSurahMeta(sNum);
    if (!meta || meta.totalVerses <= 0) continue;
    let allVerified = true;
    for (let v = 1; v <= meta.totalVerses; v += 1) {
      if (!verifiedVerseKeys.has(`${sNum}:${v}`)) {
        allVerified = false;
        break;
      }
    }
    if (allVerified) {
      completedSurahLabels.push(meta.nameLatin);
    }
  }

  const newSetoranRecords = studentRecords.filter((r) => r.entryType === 'setoran');
  const murajaahRecords = studentRecords.filter((r) => r.entryType === 'murajaah');
  const repeatRecords = studentRecords.filter((r) => r.status !== 'lulus');
  const verifiedRecords = studentRecords.filter((r) => r.status === 'lulus');

  const targetVerseCount = countUniqueTargetVerses(studentTargets);
  const targetCoveredCount = countCoveredTargetVerses(studentTargets, studentRecords);

  const avgOf = (list: TahfidzRecord[], key: keyof Pick<TahfidzRecord, 'averageScore' | 'fluencyScore' | 'accuracyScore' | 'tajwidScore' | 'makhrajScore' | 'adabScore'>) =>
    list.length > 0
      ? roundTo(list.reduce((sum, r) => sum + (Number.isFinite(r[key]) ? r[key] : 0), 0) / list.length, 1)
      : null;

  const avgScore = avgOf(verifiedRecords, 'averageScore');

  const tahfidzDataAvailable = studentRecords.length > 0;
  let qualitySummary = 'Belum tersedia catatan pemeriksaan kualitas bacaan Tahfidz pada semester ini.';
  let suggestedNotes = `Belum tersedia data setoran atau murajaah Tahfidz yang terverifikasi untuk ananda ${student.fullName} pada semester ini.`;
  let suggestedRecommendation =
    'Lakukan penyimakan setoran atau murajaah terjadwal bersama guru agar capaian hafalan ananda dapat terdokumentasi secara akurat.';

  if (tahfidzDataAvailable) {
    const scoreSource = verifiedRecords.length > 0 ? verifiedRecords : studentRecords;
    const avgFluency = avgOf(scoreSource, 'fluencyScore');
    const avgAccuracy = avgOf(scoreSource, 'accuracyScore');
    const avgTajwid = avgOf(scoreSource, 'tajwidScore');
    const avgMakhraj = avgOf(scoreSource, 'makhrajScore');

    const latestNote = studentRecords.find((r) => r.notes && r.notes.trim())?.notes.trim() || '';
    const qualityParts: string[] = [];
    if (verifiedRecords.length > 0) {
      qualityParts.push(
        `Rerata pemeriksaan lulus: Kelancaran ${avgFluency ?? '-'}, Ketepatan ${avgAccuracy ?? '-'}, Tajwid ${avgTajwid ?? '-'}, Makhraj ${avgMakhraj ?? '-'}.`
      );
    } else {
      qualityParts.push(
        `Belum ada setoran yang terverifikasi lulus pada semester ini; ${repeatRecords.length} catatan memerlukan penguatan/setoran ulang.`
      );
    }
    if (latestNote) {
      qualityParts.push(`Catatan guru terbaru: "${latestNote.slice(0, 180)}".`);
    }
    qualitySummary = qualityParts.join(' ').slice(0, 600);

    const noteParts: string[] = [];
    noteParts.push(
      `Pada semester ini tercatat ${newSetoranRecords.length} setoran hafalan baru dan ${murajaahRecords.length} kegiatan murajaah (terpisah dari nilai akademik PAI).`
    );
    if (tahfidzVerifiedVerseCount > 0) {
      noteParts.push(
        `Total ayat unik yang telah terverifikasi lulus: ${tahfidzVerifiedVerseCount} ayat${
          completedSurahLabels.length > 0
            ? `, dengan surah tuntas terverifikasi: ${completedSurahLabels.slice(0, 10).join(', ')}`
            : ''
        }.`
      );
    } else {
      noteParts.push('Belum ada ayat hafalan baru yang terverifikasi lulus pada semester ini.');
    }
    if (repeatRecords.length > 0) {
      noteParts.push(
        `Terdapat ${repeatRecords.length} catatan yang belum lulus/perlu setoran ulang dan tidak dihitung sebagai hafalan terverifikasi.`
      );
    }
    if (targetVerseCount > 0) {
      noteParts.push(
        `Ketercapaian target semester: ${targetCoveredCount} dari ${targetVerseCount} ayat target terverifikasi.`
      );
    }
    suggestedNotes = noteParts.join(' ').slice(0, 1500);

    if (repeatRecords.length > 0) {
      suggestedRecommendation =
        'Dampingi ananda mengulang perlahan ayat yang masih perlu penguatan (makhraj dan kelancaran) sebelum menyetor kembali kepada guru.';
    } else if (targetVerseCount > 0 && targetCoveredCount < targetVerseCount) {
      suggestedRecommendation = `Lanjutkan setoran bertahap untuk menuntaskan sisa ${
        targetVerseCount - targetCoveredCount
      } ayat target semester serta jaga murajaah rutin di rumah.`;
    } else if (tahfidzVerifiedVerseCount > 0) {
      suggestedRecommendation =
        'Pertahankan hafalan yang telah terverifikasi melalui murajaah teratur bersama keluarga dan lanjutkan target berikutnya sesuai arahan guru.';
    }
  }

  return {
    tahfidzDataAvailable,
    tahfidzVerifiedVerseCount,
    tahfidzCompletedSurahCount: completedSurahLabels.length,
    tahfidzCompletedSurahLabels: completedSurahLabels.slice(0, 114),
    tahfidzNewSetoranCount: newSetoranRecords.length,
    tahfidzMurajaahCount: murajaahRecords.length,
    tahfidzRepeatCount: repeatRecords.length,
    tahfidzTargetVerseCount: targetVerseCount,
    tahfidzTargetCoveredCount: targetCoveredCount,
    tahfidzAverageScore: avgScore,
    tahfidzQualitySummary: qualitySummary,
    suggestedNotes,
    suggestedRecommendation: suggestedRecommendation.slice(0, 1000),
    labelingWarnings: detectLabelingTerms(`${suggestedNotes} ${suggestedRecommendation}`),
  };
}

export function getReportCompletenessWarnings(params: {
  academic: AcademicSnapshot;
  mutabaah: MutabaahReportSnapshot;
  tahfidz: TahfidzReportSnapshot;
  tahfidzLoadError?: boolean;
}): string[] {
  const warnings: string[] = [];
  if (params.academic.academicSource === 'belum_dinilai' || params.academic.academicFinalScore === null) {
    warnings.push('Akademik PAI: belum tersedia nilai asesmen sumatif semester ini.');
  }
  if (!params.mutabaah.mutabaahDataSufficient) {
    warnings.push(
      params.mutabaah.mutabaahDataWarning ||
        "Mutaba'ah: bukti pemantauan pembiasaan masih terbatas pada semester ini."
    );
  }
  if (params.tahfidzLoadError) {
    warnings.push('Tahfidz: data setoran gagal dimuat sementara, periksa koneksi atau muat ulang.');
  } else if (!params.tahfidz.tahfidzDataAvailable) {
    warnings.push('Tahfidz: belum ada setoran atau murajaah yang tercatat pada semester ini.');
  }
  return warnings;
}

// ------------------------------------------------------------------
// Stage 5.1: Snapshot Locking & Publish-Only Metadata Helpers
// ------------------------------------------------------------------
export const PUBLISH_ALLOWED_METADATA_KEYS = [
  'status',
  'publishedBy',
  'publishedByName',
  'publishedAtIso',
  'lastChangeReason',
  'updatedAt',
  'updatedBy',
] as const;

export interface LockedAcademicDisplay {
  academicSource: IntegratedAcademicSource;
  academicFinalScore: number | null;
  academicPredicateCode: FinalPredicateCode;
  academicPredicateLabel: string;
  academicKktpThreshold: number;
  academicMasteredTps: string[];
  academicStrengtheningTps: string[];
  academicEvidenceSummary: string;
  isFrozen: true;
}

export interface LockedMutabaahDisplay {
  mutabaahDataSufficient: boolean;
  mutabaahDataWarning: string;
  mutabaahSklCategory: IntegratedReportSklCode;
  mutabaahSklLabel: string;
  mutabaahHomeCount: number;
  mutabaahSchoolCount: number;
  mutabaahReflectionCount: number;
  mutabaahVerifiedReportCount: number;
  mutabaahPortfolioCount: number;
  mutabaahHomeInfoText: string;
  mutabaahSchoolObsText: string;
  mutabaahReflectionText: string;
  isFrozen: true;
}

export interface LockedTahfidzDisplay {
  hasSnapshot: boolean;
  available: boolean;
  verifiedVerses: number;
  completedSurahCount: number;
  completedSurahLabels: string[];
  newSetoranCount: number;
  murajaahCount: number;
  repeatCount: number;
  targetVerseCount: number;
  targetCoveredCount: number;
  averageScore: number | null;
  qualitySummary: string;
  isFrozen: true;
}

/**
 * Extracts immutable display snapshots for ALL THREE report sections (A, B, C)
 * strictly from a saved report document so locked (`disetujui`/`diterbitkan`) views
 * never drift with live source mutations. Legacy reports lacking Tahfidz fields
 * remain safely readable without fabricating Tahfidz metrics.
 */
export function extractLockedReportSnapshots(report: IntegratedReport): {
  academic: LockedAcademicDisplay;
  mutabaah: LockedMutabaahDisplay;
  tahfidz: LockedTahfidzDisplay;
} {
  const hasTahfidzSnapshot = typeof report.tahfidzDataAvailable === 'boolean';
  return {
    academic: {
      academicSource: report.academicSource,
      academicFinalScore: report.academicFinalScore,
      academicPredicateCode: report.academicPredicateCode,
      academicPredicateLabel: report.academicPredicateLabel,
      academicKktpThreshold: report.academicKktpThreshold,
      academicMasteredTps: Array.isArray(report.academicMasteredTps)
        ? [...report.academicMasteredTps]
        : [],
      academicStrengtheningTps: Array.isArray(report.academicStrengtheningTps)
        ? [...report.academicStrengtheningTps]
        : [],
      academicEvidenceSummary: report.academicEvidenceSummary || '',
      isFrozen: true,
    },
    mutabaah: {
      mutabaahDataSufficient: Boolean(report.mutabaahDataSufficient),
      mutabaahDataWarning: report.mutabaahDataWarning || '',
      mutabaahSklCategory: report.mutabaahSklCategory,
      mutabaahSklLabel: report.mutabaahSklLabel || '',
      mutabaahHomeCount: report.mutabaahHomeCount ?? 0,
      mutabaahSchoolCount: report.mutabaahSchoolCount ?? 0,
      mutabaahReflectionCount: report.mutabaahReflectionCount ?? 0,
      mutabaahVerifiedReportCount: report.mutabaahVerifiedReportCount ?? 0,
      mutabaahPortfolioCount: report.mutabaahPortfolioCount ?? 0,
      mutabaahHomeInfoText: report.mutabaahHomeInfoText || '',
      mutabaahSchoolObsText: report.mutabaahSchoolObsText || '',
      mutabaahReflectionText: report.mutabaahReflectionText || '',
      isFrozen: true,
    },
    tahfidz: {
      hasSnapshot: hasTahfidzSnapshot,
      available: hasTahfidzSnapshot ? Boolean(report.tahfidzDataAvailable) : false,
      verifiedVerses: report.tahfidzVerifiedVerseCount ?? 0,
      completedSurahCount: report.tahfidzCompletedSurahCount ?? 0,
      completedSurahLabels: Array.isArray(report.tahfidzCompletedSurahLabels)
        ? [...report.tahfidzCompletedSurahLabels]
        : [],
      newSetoranCount: report.tahfidzNewSetoranCount ?? 0,
      murajaahCount: report.tahfidzMurajaahCount ?? 0,
      repeatCount: report.tahfidzRepeatCount ?? 0,
      targetVerseCount: report.tahfidzTargetVerseCount ?? 0,
      targetCoveredCount: report.tahfidzTargetCoveredCount ?? 0,
      averageScore: report.tahfidzAverageScore ?? null,
      qualitySummary: report.tahfidzQualitySummary ?? '',
      isFrozen: true,
    },
  };
}

function isNonNegInt(v: unknown): boolean {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function isValidOptScore100(v: unknown): boolean {
  return v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100);
}

/**
 * Validates that an already-approved report document has an intact, consistent snapshot
 * before transitioning `disetujui -> diterbitkan`. Publish MUST abort if invalid rather
 * than regenerating from live data. Legacy reports without Tahfidz fields are accepted.
 */
export function validateApprovedSnapshotForPublish(
  report: IntegratedReport | null | undefined
): { valid: boolean; error?: string } {
  if (!report) {
    return {
      valid: false,
      error: 'Snapshot rapor yang disetujui tidak ditemukan. Muat ulang halaman sebelum menerbitkan.',
    };
  }
  if (report.status !== 'disetujui') {
    return {
      valid: false,
      error: 'Rapor hanya dapat diterbitkan dari status "Disetujui Guru".',
    };
  }
  if (
    report.academicSource !== 'gradebook_final' &&
    report.academicSource !== 'sumatif_live' &&
    report.academicSource !== 'belum_dinilai'
  ) {
    return {
      valid: false,
      error: 'Snapshot sumber nilai akademik tidak valid. Batalkan persetujuan untuk memeriksa ulang rapor.',
    };
  }
  if (!isValidOptScore100(report.academicFinalScore)) {
    return {
      valid: false,
      error: 'Snapshot nilai akhir akademik tidak valid (harus kosong atau angka 0–100).',
    };
  }
  if (
    !Array.isArray(report.academicMasteredTps) ||
    !Array.isArray(report.academicStrengtheningTps)
  ) {
    return {
      valid: false,
      error: 'Snapshot daftar Tujuan Pembelajaran akademik tidak lengkap.',
    };
  }
  if (
    typeof report.academicDescriptionFinal !== 'string' ||
    report.academicDescriptionFinal.trim().length < 10
  ) {
    return {
      valid: false,
      error: 'Snapshot deskripsi akademik akhir tidak valid (minimal 10 karakter).',
    };
  }
  if (
    typeof report.mutabaahDescriptionFinal !== 'string' ||
    report.mutabaahDescriptionFinal.trim().length < 10
  ) {
    return {
      valid: false,
      error: 'Snapshot deskripsi Mutaba\'ah akhir tidak valid (minimal 10 karakter).',
    };
  }
  if (typeof report.mutabaahDataSufficient !== 'boolean') {
    return {
      valid: false,
      error: 'Snapshot status kecukupan data Mutaba\'ah tidak valid.',
    };
  }
  if (
    !isNonNegInt(report.mutabaahHomeCount) ||
    !isNonNegInt(report.mutabaahSchoolCount) ||
    !isNonNegInt(report.mutabaahReflectionCount) ||
    !isNonNegInt(report.mutabaahVerifiedReportCount) ||
    !isNonNegInt(report.mutabaahPortfolioCount)
  ) {
    return {
      valid: false,
      error: 'Snapshot hitungan bukti Mutaba\'ah tidak valid.',
    };
  }
  // Optional Tahfidz block: validate integrity when present; legacy reports without it stay valid
  if (typeof report.tahfidzDataAvailable === 'boolean') {
    const optCounters = [
      report.tahfidzVerifiedVerseCount,
      report.tahfidzCompletedSurahCount,
      report.tahfidzNewSetoranCount,
      report.tahfidzMurajaahCount,
      report.tahfidzRepeatCount,
      report.tahfidzTargetVerseCount,
      report.tahfidzTargetCoveredCount,
    ];
    if (optCounters.some((c) => c !== undefined && !isNonNegInt(c))) {
      return {
        valid: false,
        error: 'Snapshot hitungan Tahfidz tidak valid (tidak boleh negatif atau non-angka).',
      };
    }
    if (report.tahfidzAverageScore !== undefined && !isValidOptScore100(report.tahfidzAverageScore)) {
      return {
        valid: false,
        error: 'Snapshot rerata skor Tahfidz tidak valid (harus kosong atau angka 0–100).',
      };
    }
    if (
      report.tahfidzCompletedSurahLabels !== undefined &&
      !Array.isArray(report.tahfidzCompletedSurahLabels)
    ) {
      return {
        valid: false,
        error: 'Snapshot daftar surah tuntas Tahfidz tidak valid.',
      };
    }
  }
  return { valid: true };
}

/**
 * Builds the strict metadata-only patch for `disetujui -> diterbitkan` transitions.
 * Caller attaches `updatedAt: serverTimestamp()` so the final affectedKeys set equals
 * PUBLISH_ALLOWED_METADATA_KEYS with zero snapshot field mutations.
 */
export function buildPublishMetadataPatch(params: {
  publishedBy: string;
  publishedByName: string;
  publishedAtIso: string;
  lastChangeReason: string;
  updatedBy: string;
}): {
  status: 'diterbitkan';
  publishedBy: string;
  publishedByName: string;
  publishedAtIso: string;
  lastChangeReason: string;
  updatedBy: string;
} {
  return {
    status: 'diterbitkan',
    publishedBy: params.publishedBy,
    publishedByName: (params.publishedByName || 'Guru PAI').trim().slice(0, 120),
    publishedAtIso: params.publishedAtIso,
    lastChangeReason: params.lastChangeReason.trim().slice(0, 300),
    updatedBy: params.updatedBy,
  };
}

// ------------------------------------------------------------------
// Parent visibility helper (strict read-only published isolation)
// ------------------------------------------------------------------
export function isReportVisibleToParent(
  report: Pick<IntegratedReport, 'status' | 'studentId' | 'publishedFamilyId'>,
  activeFamilyId: string,
  linkedStudentIds: string[]
): boolean {
  return (
    report.status === 'diterbitkan' &&
    Boolean(activeFamilyId) &&
    report.publishedFamilyId === activeFamilyId &&
    linkedStudentIds.includes(report.studentId)
  );
}

