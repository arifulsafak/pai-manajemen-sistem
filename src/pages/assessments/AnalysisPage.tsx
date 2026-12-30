import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  Printer,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import { listLearningObjectives } from '../../repositories/curriculumRepository';
import { listAssessments, listScores } from '../../repositories/assessmentRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import {
  StatusDistributionChart,
  TpMasteryChart,
} from '../../features/assessments/AnalyticsCharts';
import {
  ASSESSMENT_TYPE_LABELS,
  ROMAN_GRADE,
  SCORE_STATUS_LABELS,
} from '../../utils/constants';
import {
  computeClassRecap,
  computeTpAnalytics,
} from '../../utils/assessmentUtils';
import { exportAnalysisRecapToExcel } from '../../utils/assessmentExcel';
import type {
  Assessment,
  ClassRoom,
  LearningObjective,
  Score,
  SemesterType,
  Student,
} from '../../types';

export function AnalysisPage() {
  const { profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const academicYearId = selectedYear?.id || '';

  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [tps, setTps] = useState<LearningObjective[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [semesterFilter, setSemesterFilter] = useState<'all' | SemesterType>('all');
  const [classFilter, setClassFilter] = useState<string>('all');

  const loadData = useCallback(async () => {
    if (!schoolId || !academicYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [cList, sList, tpList, aList, scList] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
        listLearningObjectives(schoolId, academicYearId),
        listAssessments(schoolId, academicYearId),
        listScores(schoolId, academicYearId),
      ]);
      const sortedClasses = cList.sort((a, b) => a.grade - b.grade);
      setClasses(sortedClasses);
      setStudents(sList.filter((s) => s.status === 'active'));
      setTps(tpList);
      setAssessments(aList);
      setScores(scList);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classFilter) || null,
    [classes, classFilter]
  );

  const filteredAssessments = useMemo(() => {
    return assessments.filter((a) => {
      if (semesterFilter !== 'all' && a.semester !== semesterFilter) return false;
      if (classFilter !== 'all' && a.classId !== classFilter) return false;
      return true;
    });
  }, [assessments, semesterFilter, classFilter]);

  const assessmentIds = useMemo(
    () => new Set(filteredAssessments.map((a) => a.id)),
    [filteredAssessments]
  );

  const filteredScores = useMemo(
    () => scores.filter((s) => assessmentIds.has(s.assessmentId)),
    [scores, assessmentIds]
  );

  const filteredTps = useMemo(() => {
    return tps.filter((tp) => {
      if (semesterFilter !== 'all' && tp.semester !== semesterFilter) return false;
      if (selectedClass && tp.grade !== selectedClass.grade) return false;
      return true;
    });
  }, [tps, semesterFilter, selectedClass]);

  const filteredStudents = useMemo(() => {
    if (classFilter === 'all') return students;
    return students.filter((s) => s.currentClassId === classFilter);
  }, [students, classFilter]);

  const tpRows = useMemo(
    () => computeTpAnalytics(filteredTps, filteredAssessments, filteredScores),
    [filteredTps, filteredAssessments, filteredScores]
  );

  const recapRows = useMemo(
    () => computeClassRecap(filteredStudents, filteredAssessments, filteredScores),
    [filteredStudents, filteredAssessments, filteredScores]
  );

  const totals = useMemo(() => {
    const tuntas = filteredScores.filter((s) => s.status === 'tuntas').length;
    const pengayaan = filteredScores.filter((s) => s.status === 'pengayaan').length;
    const remedial = filteredScores.filter((s) => s.status === 'belum_tuntas').length;
    const count = filteredScores.length;
    const avg =
      count > 0
        ? Math.round(
            (filteredScores.reduce((acc, s) => acc + s.finalScore, 0) / count) * 10
          ) / 10
        : 0;
    const passPct =
      count > 0 ? Math.round(((tuntas + pengayaan) / count) * 1000) / 10 : 0;
    return { tuntas, pengayaan, remedial, count, avg, passPct };
  }, [filteredScores]);

  const remedialQueue = useMemo(
    () =>
      filteredScores
        .filter((s) => s.status === 'belum_tuntas')
        .sort((a, b) => a.finalScore - b.finalScore),
    [filteredScores]
  );

  const enrichmentQueue = useMemo(
    () =>
      filteredScores
        .filter((s) => s.status === 'pengayaan')
        .sort((a, b) => b.finalScore - a.finalScore),
    [filteredScores]
  );

  const assessmentMap = useMemo(
    () => new Map(filteredAssessments.map((a) => [a.id, a])),
    [filteredAssessments]
  );

  if (!selectedYear) {
    return (
      <EmptyState
        title="Belum ada tahun ajaran aktif"
        description="Pilih atau tambahkan tahun ajaran terlebih dahulu untuk melihat analisis hasil belajar."
      />
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Tahap 6 · Evaluasi & Pelaporan Kelas · TA {selectedYear.name}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Analisis Ketercapaian TP & Rekap Kelas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Grafik ketuntasan TP, distribusi capaian siswa, daftar tindak lanjut remedial/pengayaan, serta rekap nilai kelas berbobot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" />
            Cetak
          </button>
          <button
            type="button"
            disabled={tpRows.length === 0 && recapRows.length === 0}
            onClick={() =>
              exportAnalysisRecapToExcel(
                tpRows,
                recapRows,
                filteredAssessments,
                selectedYear.name,
                selectedClass?.name || 'semua-kelas'
              )
            }
            className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Ekspor Rekap Excel
          </button>
        </div>
      </section>

      {/* Filters */}
      <section className="print:hidden rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap gap-3 items-center">
        <select
          value={semesterFilter}
          onChange={(e) => setSemesterFilter(e.target.value as 'all' | SemesterType)}
          aria-label="Filter semester analisis"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
        >
          <option value="all">Semua Semester</option>
          <option value="ganjil">Semester Ganjil</option>
          <option value="genap">Semester Genap</option>
        </select>

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          aria-label="Filter kelas analisis"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
        >
          <option value="all">Semua Kelas (I–VI)</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} (Fase {c.phase})
            </option>
          ))}
        </select>
      </section>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <TableSkeleton rows={5} />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <ErrorState message={error} onRetry={() => void loadData()} />
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Rata-rata Nilai</p>
                <TrendingUp className="h-4 w-4 text-toska-600" />
              </div>
              <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {totals.avg}
              </p>
              <p className="mt-1 text-xs text-slate-500">Dari {totals.count} entri nilai</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Tingkat Ketuntasan</p>
                <CheckCircle2 className="h-4 w-4 text-toska-600" />
              </div>
              <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {totals.passPct}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {totals.tuntas + totals.pengayaan} tuntas/pengayaan
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Perlu Remedial</p>
                <AlertTriangle className="h-4 w-4 text-[#e16152]" />
              </div>
              <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {totals.remedial}
              </p>
              <p className="mt-1 text-xs text-slate-500">Nilai akhir di bawah KKTP</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Kandidat Pengayaan</p>
                <Award className="h-4 w-4 text-[#2563eb]" />
              </div>
              <p className="mt-2.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {totals.pengayaan}
              </p>
              <p className="mt-1 text-xs text-slate-500">Melampaui target pengayaan</p>
            </div>
          </section>

          {/* Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Grafik Ketuntasan per TP
                  </h2>
                  <p className="text-xs text-slate-500">
                    Persentase siswa tuntas dan pengayaan terhadap seluruh entri nilai TP.
                  </p>
                </div>
                <BarChart3 className="h-4 w-4 text-toska-600" />
              </div>
              <TpMasteryChart rows={tpRows} />
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">
                Distribusi Status Capaian
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 mb-5">
                Proporsi seluruh nilai asesmen sesuai batas KKTP masing-masing.
              </p>
              <StatusDistributionChart
                tuntasCount={totals.tuntas}
                pengayaanCount={totals.pengayaan}
                remedialCount={totals.remedial}
              />
            </div>
          </section>

          {/* TP Analytics Table */}
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-bold text-slate-900">
                Analisis Ketercapaian Tujuan Pembelajaran (TP)
              </h2>
            </div>
            {tpRows.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                Belum ada TP untuk filter yang dipilih.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">TP / Kelas</th>
                      <th className="px-4 py-3">Deskripsi & Elemen</th>
                      <th className="px-4 py-3 text-center whitespace-nowrap">Asesmen</th>
                      <th className="px-4 py-3 text-center whitespace-nowrap">Rata-rata</th>
                      <th className="px-4 py-3 text-center whitespace-nowrap">Tuntas</th>
                      <th className="px-4 py-3 text-center whitespace-nowrap">Pengayaan</th>
                      <th className="px-4 py-3 text-center whitespace-nowrap">Remedial</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Ketuntasan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {tpRows.map((r) => (
                      <tr key={r.tpId} className="align-top">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">{r.code}</p>
                          <p className="text-slate-500">
                            Kls {ROMAN_GRADE[r.grade] || r.grade} · {r.semester}
                          </p>
                        </td>
                        <td className="px-4 py-3 max-w-[300px]">
                          <p className="text-slate-800">{r.description}</p>
                          <p className="text-slate-500 mt-0.5">{r.element}</p>
                        </td>
                        <td className="px-4 py-3 text-center font-mono tabular-nums">
                          {r.assessmentCount}
                        </td>
                        <td className="px-4 py-3 text-center font-mono font-semibold tabular-nums">
                          {r.scoreCount > 0 ? r.averageScore : '-'}
                        </td>
                        <td className="px-4 py-3 text-center font-mono tabular-nums text-toska-700">
                          {r.tuntasCount}
                        </td>
                        <td className="px-4 py-3 text-center font-mono tabular-nums text-[#2563eb]">
                          {r.pengayaanCount}
                        </td>
                        <td className="px-4 py-3 text-center font-mono tabular-nums text-[#c44536]">
                          {r.remedialCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                          {r.scoreCount > 0 ? `${r.passRatePct}%` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Remedial & Enrichment Lists */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900 mb-1">
                Daftar Tindak Lanjut Remedial ({remedialQueue.length})
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Peserta didik dengan nilai akhir di bawah KKTP asesmen.
              </p>
              {remedialQueue.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  Tidak ada peserta didik yang memerlukan remedial pada filter ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {remedialQueue.map((s) => {
                    const asm = assessmentMap.get(s.assessmentId);
                    return (
                      <li key={s.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{s.studentName}</p>
                          <p className="text-slate-500 truncate">
                            {asm?.title || s.assessmentId} · KKTP {asm?.kktpScore ?? '-'}
                          </p>
                          {s.remedialNote && (
                            <p className="text-slate-600 mt-0.5">{s.remedialNote}</p>
                          )}
                        </div>
                        <span className="font-mono font-bold text-[#c44536] tabular-nums shrink-0">
                          {s.finalScore}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900 mb-1">
                Daftar Program Pengayaan ({enrichmentQueue.length})
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Peserta didik yang melampaui ambang pengayaan.
              </p>
              {enrichmentQueue.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  Belum ada peserta didik dalam kategori pengayaan pada filter ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {enrichmentQueue.map((s) => {
                    const asm = assessmentMap.get(s.assessmentId);
                    return (
                      <li key={s.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{s.studentName}</p>
                          <p className="text-slate-500 truncate">{asm?.title || s.assessmentId}</p>
                          {s.enrichmentNote && (
                            <p className="text-slate-600 mt-0.5">{s.enrichmentNote}</p>
                          )}
                        </div>
                        <span className="font-mono font-bold text-[#2563eb] tabular-nums shrink-0">
                          {s.finalScore}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          {/* Class Recap Matrix */}
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-bold text-slate-900">
                Rekap Nilai Kelas {selectedClass ? `— ${selectedClass.name}` : '(Semua Kelas)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rata-rata dihitung secara berbobot berdasarkan bobot tiap asesmen yang telah dinilai.
              </p>
            </div>
            {recapRows.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                Belum ada peserta didik aktif untuk filter kelas ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Siswa</th>
                      <th className="px-3 py-3 whitespace-nowrap">Kelas</th>
                      {filteredAssessments.map((a) => (
                        <th key={a.id} className="px-3 py-3 text-center whitespace-nowrap">
                          <span className="block text-slate-800 max-w-[120px] truncate" title={a.title}>
                            {a.title}
                          </span>
                          <span className="font-normal text-[11px] text-slate-500">
                            {ASSESSMENT_TYPE_LABELS[a.type]} · b:{a.weight}
                          </span>
                        </th>
                      ))}
                      <th className="px-3 py-3 text-center whitespace-nowrap">Rata-rata</th>
                      <th className="px-3 py-3 text-center whitespace-nowrap">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recapRows.map((row) => {
                      const statusClass =
                        row.overallStatus === 'pengayaan'
                          ? 'text-[#2563eb] font-semibold'
                          : row.overallStatus === 'tuntas'
                            ? 'text-toska-700 font-semibold'
                            : row.overallStatus === 'belum_tuntas'
                              ? 'text-[#c44536] font-semibold'
                              : 'text-slate-400';
                      return (
                        <tr key={row.studentId} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <p className="font-medium text-slate-900">{row.studentName}</p>
                            {row.nis && (
                              <p className="text-[11px] text-slate-400 font-mono">{row.nis}</p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-slate-600">
                            Kls {ROMAN_GRADE[row.grade] || row.grade}
                          </td>
                          {filteredAssessments.map((a) => {
                            const sc = row.scoresByAssessment[a.id];
                            return (
                              <td
                                key={a.id}
                                className={`px-3 py-2.5 text-center font-mono tabular-nums ${
                                  sc?.status === 'belum_tuntas'
                                    ? 'text-[#c44536] font-semibold'
                                    : sc?.status === 'pengayaan'
                                      ? 'text-[#2563eb] font-semibold'
                                      : 'text-slate-800'
                                }`}
                              >
                                {sc ? sc.finalScore : '-'}
                              </td>
                            );
                          })}
                          <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums text-slate-900">
                            {row.completedCount > 0 ? row.weightedAverage : '-'}
                          </td>
                          <td className={`px-3 py-2.5 text-center whitespace-nowrap ${statusClass}`}>
                            {row.overallStatus === 'belum_dinilai'
                              ? 'Belum Dinilai'
                              : SCORE_STATUS_LABELS[row.overallStatus]}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
