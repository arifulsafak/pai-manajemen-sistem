import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { listClasses } from '../../repositories/classRepository';
import { listStudents } from '../../repositories/studentRepository';
import {
  listCurriculumItems,
  listLearningObjectives,
  listLearningPlans,
} from '../../repositories/curriculumRepository';
import {
  listAcademicEvents,
  listLessonModules,
  listTeachingSchedules,
} from '../../repositories/planningRepository';
import { listTeachingJournals } from '../../repositories/journalRepository';
import { listAssessments, listScores } from '../../repositories/assessmentRepository';
import {
  listTahfidzRecords,
  listTahfidzTargets,
} from '../../repositories/tahfidzRepository';
import { listDocumentArchives } from '../../repositories/documentRepository';
import { listAdminTasks } from '../../repositories/adminTaskRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { EmptyState, ErrorState, TableSkeleton } from '../../components/StateViews';
import {
  PrintableReportView,
  type PrintableReportType,
} from '../../features/reports/PrintableReportView';
import {
  computeAdminChecklist,
  computeJournalReportTotals,
} from '../../utils/adminReportUtils';
import { computeClassRecap } from '../../utils/assessmentUtils';
import { computeStudentTahfidzProgress } from '../../utils/tahfidzUtils';
import { exportIntegratedReportToExcel } from '../../utils/reportExcel';
import {
  DEFAULT_SCHOOL_NAME,
  DEFAULT_SCHOOL_NPSN,
  SCORE_STATUS_LABELS,
} from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  AcademicEvent,
  AdminTask,
  Assessment,
  ClassRoom,
  CurriculumItem,
  DocumentArchive,
  LearningObjective,
  LearningPlan,
  LessonModule,
  Score,
  SemesterType,
  Student,
  TahfidzRecord,
  TahfidzTarget,
  TeachingJournal,
  TeachingSchedule,
} from '../../types';

export function ReportsPage() {
  const { profile, school } = useAuth();
  const { selectedYear } = useAcademicYears();

  const schoolId = profile?.schoolId || school?.schoolId || '';
  const academicYearId = selectedYear?.id || '';

  const [tab, setTab] = useState<PrintableReportType>('akademik');
  const [semesterFilter, setSemesterFilter] = useState<'all' | SemesterType>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [printOpen, setPrintOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [cps, setCps] = useState<CurriculumItem[]>([]);
  const [tps, setTps] = useState<LearningObjective[]>([]);
  const [plans, setPlans] = useState<LearningPlan[]>([]);
  const [events, setEvents] = useState<AcademicEvent[]>([]);
  const [schedules, setSchedules] = useState<TeachingSchedule[]>([]);
  const [modules, setModules] = useState<LessonModule[]>([]);
  const [journals, setJournals] = useState<TeachingJournal[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [tahfidzTargets, setTahfidzTargets] = useState<TahfidzTarget[]>([]);
  const [tahfidzRecords, setTahfidzRecords] = useState<TahfidzRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentArchive[]>([]);
  const [tasks, setTasks] = useState<AdminTask[]>([]);

  const loadData = useCallback(async () => {
    if (!schoolId || !academicYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [
        cList,
        sList,
        cpList,
        tpList,
        plList,
        evList,
        schList,
        modList,
        jList,
        aList,
        scList,
        ttList,
        trList,
        docList,
        tList,
      ] = await Promise.all([
        listClasses(schoolId),
        listStudents(schoolId),
        listCurriculumItems(schoolId, academicYearId),
        listLearningObjectives(schoolId, academicYearId),
        listLearningPlans(schoolId, academicYearId),
        listAcademicEvents(schoolId, academicYearId),
        listTeachingSchedules(schoolId, academicYearId),
        listLessonModules(schoolId, academicYearId),
        listTeachingJournals(schoolId, academicYearId),
        listAssessments(schoolId, academicYearId),
        listScores(schoolId, academicYearId),
        listTahfidzTargets(schoolId, academicYearId),
        listTahfidzRecords(schoolId, academicYearId),
        listDocumentArchives(schoolId, academicYearId),
        listAdminTasks(schoolId, academicYearId),
      ]);
      setClasses(cList.sort((a, b) => a.grade - b.grade));
      setStudents(sList);
      setCps(cpList);
      setTps(tpList);
      setPlans(plList);
      setEvents(evList);
      setSchedules(schList);
      setModules(modList);
      setJournals(jList);
      setAssessments(aList);
      setScores(scList);
      setTahfidzTargets(ttList);
      setTahfidzRecords(trList);
      setDocuments(docList);
      setTasks(tList);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }, [schoolId, academicYearId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeStudents = useMemo(
    () =>
      students.filter((s) => {
        if (s.status !== 'active') return false;
        if (classFilter !== 'all' && s.currentClassId !== classFilter) return false;
        return true;
      }),
    [students, classFilter]
  );

  const filteredJournals = useMemo(
    () =>
      journals.filter((j) => {
        if (semesterFilter !== 'all' && j.semester !== semesterFilter) return false;
        if (classFilter !== 'all' && j.classId !== classFilter) return false;
        return true;
      }),
    [journals, semesterFilter, classFilter]
  );

  const filteredAssessments = useMemo(
    () =>
      assessments.filter((a) => {
        if (semesterFilter !== 'all' && a.semester !== semesterFilter) return false;
        if (classFilter !== 'all' && a.classId !== classFilter) return false;
        return true;
      }),
    [assessments, semesterFilter, classFilter]
  );

  const assessmentIdSet = useMemo(
    () => new Set(filteredAssessments.map((a) => a.id)),
    [filteredAssessments]
  );

  const filteredScores = useMemo(
    () => scores.filter((s) => assessmentIdSet.has(s.assessmentId)),
    [scores, assessmentIdSet]
  );

  const filteredTargets = useMemo(
    () =>
      tahfidzTargets.filter((t) => {
        if (semesterFilter !== 'all' && t.semester !== semesterFilter) return false;
        if (classFilter !== 'all' && t.classId !== classFilter) return false;
        return true;
      }),
    [tahfidzTargets, semesterFilter, classFilter]
  );

  const filteredRecords = useMemo(
    () =>
      tahfidzRecords.filter((r) => {
        if (semesterFilter !== 'all' && r.semester !== semesterFilter) return false;
        if (classFilter !== 'all' && r.classId !== classFilter) return false;
        return true;
      }),
    [tahfidzRecords, semesterFilter, classFilter]
  );

  const checklist = useMemo(
    () =>
      computeAdminChecklist({
        classes,
        students,
        curriculumItems: cps,
        learningObjectives: tps,
        learningPlans: plans,
        academicEvents: events,
        schedules,
        lessonModules: modules,
        journals,
        assessments,
        scores,
        tahfidzTargets,
        tahfidzRecords,
        documents,
        tasks,
      }),
    [
      classes,
      students,
      cps,
      tps,
      plans,
      events,
      schedules,
      modules,
      journals,
      assessments,
      scores,
      tahfidzTargets,
      tahfidzRecords,
      documents,
      tasks,
    ]
  );

  const journalTotals = useMemo(
    () => computeJournalReportTotals(filteredJournals),
    [filteredJournals]
  );

  const classRecap = useMemo(
    () => computeClassRecap(activeStudents, filteredAssessments, filteredScores),
    [activeStudents, filteredAssessments, filteredScores]
  );

  const tahfidzProgress = useMemo(
    () =>
      computeStudentTahfidzProgress(
        activeStudents,
        classes,
        filteredTargets,
        filteredRecords
      ),
    [activeStudents, classes, filteredTargets, filteredRecords]
  );

  const completedChecklistCount = checklist.filter((c) => c.completed).length;
  const semesterLabel =
    semesterFilter === 'all'
      ? 'Ganjil & Genap'
      : semesterFilter === 'ganjil'
      ? 'Ganjil'
      : 'Genap';
  const classLabel =
    classFilter === 'all'
      ? 'Semua Kelas (I–VI)'
      : classes.find((c) => c.id === classFilter)?.name || 'Kelas';

  function handleExportExcel() {
    exportIntegratedReportToExcel({
      schoolName: school?.name || DEFAULT_SCHOOL_NAME,
      npsn: school?.npsn || DEFAULT_SCHOOL_NPSN,
      academicYearName: selectedYear?.name || 'Umum',
      checklist,
      journals: filteredJournals,
      classRecap,
      tahfidzProgress,
      documents,
    });
  }

  return (
    <div className="space-y-6">
      <div className={printOpen ? 'print:hidden space-y-6' : 'space-y-6'}>
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {school?.name || DEFAULT_SCHOOL_NAME} · TA {selectedYear?.name || '—'}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Laporan Terpadu & Cetak A4
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Rekap akademik, jurnal mengajar, nilai asesmen, tahfidz, dan kelengkapan administrasi siap cetak / PDF A4 dan Excel.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              Muat Ulang
            </button>
            <button
              type="button"
              disabled={loading || !academicYearId}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-toska-200 bg-toska-50 px-3.5 py-2 text-sm font-semibold text-toska-800 hover:bg-toska-100 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Ekspor Excel
            </button>
            <button
              type="button"
              disabled={loading || !academicYearId}
              onClick={() => setPrintOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              Cetak / PDF A4
            </button>
          </div>
        </section>

        {/* Filters */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['akademik', 'Akademik Terpadu'],
                ['jurnal', 'Laporan Jurnal'],
                ['nilai', 'Rekap Nilai'],
                ['tahfidz', 'Laporan Tahfidz'],
                ['administrasi', 'Administrasi & Arsip'],
              ] as [PrintableReportType, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab === key
                    ? 'bg-toska-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter semester"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value as 'all' | SemesterType)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="all">Semua Semester</option>
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>

            <select
              aria-label="Filter kelas"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="all">Semua Kelas (I–VI)</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Summary KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Kelengkapan Admin</span>
              <CheckCircle2 className="h-4 w-4 text-toska-600" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {completedChecklistCount}/{checklist.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Komponen aktif</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Jurnal & Presensi</span>
              <FileText className="h-4 w-4 text-[#2563eb]" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {journalTotals.sessions}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {journalTotals.totalJp} JP · {journalTotals.attendanceRate}% hadir
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Asesmen & Nilai</span>
              <ClipboardCheck className="h-4 w-4 text-[#d97706]" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {filteredAssessments.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {filteredScores.length} entri nilai tercatat
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Setoran Tahfidz</span>
              <BookMarked className="h-4 w-4 text-toska-600" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {filteredRecords.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {filteredTargets.length} target aktif
            </p>
          </div>
        </section>

        {loading ? (
          <TableSkeleton rows={6} />
        ) : !academicYearId ? (
          <EmptyState
            title="Tahun ajaran belum dipilih"
            description="Pilih atau tambahkan tahun ajaran aktif terlebih dahulu untuk memuat laporan terpadu."
          />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadData()} />
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {(tab === 'akademik' || tab === 'administrasi') && (
              <div className="p-5 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900 mb-3">
                  Ringkasan Kesiapan Administrasi ({semesterLabel})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {checklist.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          item.completed ? 'text-toska-700' : 'text-[#d97706]'
                        }`}
                      >
                        {item.completed ? 'Lengkap' : 'Perlu Dilengkapi'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'jurnal' && (
              <div className="overflow-x-auto">
                {filteredJournals.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="Belum ada jurnal mengajar"
                      description="Tambahkan entri pada modul Jurnal Mengajar untuk melihat rekapitulasi di sini."
                    />
                  </div>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Tanggal</th>
                        <th className="px-4 py-3">Kelas</th>
                        <th className="px-4 py-3 text-center">JP</th>
                        <th className="px-4 py-3">Materi</th>
                        <th className="px-4 py-3">Metode</th>
                        <th className="px-4 py-3 text-center">H / S / I / A</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredJournals.map((j) => (
                        <tr key={j.id}>
                          <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap text-slate-600">
                            {formatIndonesianDate(j.date)}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">
                            {j.className}
                          </td>
                          <td className="px-4 py-3 text-center font-mono tabular-nums">
                            {j.jpCount}
                          </td>
                          <td className="px-4 py-3 text-slate-800">{j.materialTitle}</td>
                          <td className="px-4 py-3 text-slate-600">{j.method}</td>
                          <td className="px-4 py-3 text-center font-mono text-xs tabular-nums whitespace-nowrap">
                            {j.attendanceSummary.hadir} / {j.attendanceSummary.sakit} /{' '}
                            {j.attendanceSummary.izin} / {j.attendanceSummary.alpha}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {tab === 'nilai' && (
              <div className="overflow-x-auto">
                {classRecap.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="Belum ada peserta didik / nilai"
                      description="Pastikan data siswa dan nilai asesmen sudah tersedia untuk kelas yang dipilih."
                    />
                  </div>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Nama Siswa</th>
                        <th className="px-4 py-3">NIS</th>
                        <th className="px-4 py-3 text-center">Asesmen</th>
                        <th className="px-4 py-3 text-center">Rata-rata</th>
                        <th className="px-4 py-3 text-center">Remedial</th>
                        <th className="px-4 py-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {classRecap.map((r) => (
                        <tr key={r.studentId}>
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {r.studentName}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500">
                            {r.nis || '—'}
                          </td>
                          <td className="px-4 py-3 text-center font-mono tabular-nums text-xs">
                            {r.completedCount}/{r.completedCount + r.missingCount}
                          </td>
                          <td className="px-4 py-3 text-center font-mono font-semibold tabular-nums">
                            {r.completedCount > 0 ? r.weightedAverage : '—'}
                          </td>
                          <td className="px-4 py-3 text-center font-mono tabular-nums">
                            {r.remedialCount}
                          </td>
                          <td className="px-4 py-3 text-center text-xs font-semibold">
                            {r.overallStatus === 'belum_dinilai' ? (
                              <span className="text-slate-400">Belum Dinilai</span>
                            ) : (
                              <span
                                className={
                                  r.overallStatus === 'belum_tuntas'
                                    ? 'text-[#c44536]'
                                    : r.overallStatus === 'pengayaan'
                                    ? 'text-[#2563eb]'
                                    : 'text-toska-700'
                                }
                              >
                                {SCORE_STATUS_LABELS[r.overallStatus]}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {tab === 'tahfidz' && (
              <div className="overflow-x-auto">
                {tahfidzProgress.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="Belum ada progress tahfidz"
                      description="Catat target hafalan dan setoran pada modul Tahfidz Digital."
                    />
                  </div>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Nama Siswa</th>
                        <th className="px-4 py-3">Kelas</th>
                        <th className="px-4 py-3 text-center">Ayat Unik Lulus</th>
                        <th className="px-4 py-3 text-center">Capaian Target</th>
                        <th className="px-4 py-3 text-center">Setoran / Murajaah</th>
                        <th className="px-4 py-3 text-center">Skor 5 Aspek</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {tahfidzProgress.map((p) => (
                        <tr key={p.studentId}>
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {p.studentName}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{p.className}</td>
                          <td className="px-4 py-3 text-center font-mono font-semibold tabular-nums text-toska-700">
                            {p.passedVerseCount}
                          </td>
                          <td className="px-4 py-3 text-center font-mono tabular-nums">
                            {p.targetVerseCount > 0 ? `${p.targetPct}%` : '—'}
                          </td>
                          <td className="px-4 py-3 text-center font-mono tabular-nums text-xs">
                            {p.setoranCount} / {p.murajaahCount}
                          </td>
                          <td className="px-4 py-3 text-center font-mono font-semibold tabular-nums">
                            {p.averageScore > 0 ? p.averageScore : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {tab === 'akademik' && (
              <div className="p-5 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 text-xs text-slate-600">
                <span>
                  Gunakan tombol <strong>Cetak / PDF A4</strong> untuk menghasilkan dokumen resmi berkop sekolah dan kolom tanda tangan Kepala Sekolah & Guru PAI.
                </span>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 font-semibold text-toska-700 hover:underline"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh Workbook Excel 6-Sheet
                </button>
              </div>
            )}
          </section>
        )}
      </div>

      {printOpen && (
        <PrintableReportView
          reportType={tab}
          school={school}
          academicYear={selectedYear}
          semesterLabel={semesterLabel}
          classLabel={classLabel}
          checklist={checklist}
          journals={filteredJournals}
          journalTotals={journalTotals}
          classRecap={classRecap}
          tahfidzProgress={tahfidzProgress}
          documents={documents}
          onClose={() => setPrintOpen(false)}
        />
      )}
    </div>
  );
}
