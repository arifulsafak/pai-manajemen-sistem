import { useEffect, useMemo, useState } from 'react';
import { FileText, Printer } from 'lucide-react';
import {
  FOLLOW_UP_NEED_META,
  FOLLOW_UP_STATUS_META,
  PORTFOLIO_EVIDENCE_LABELS,
  PORTFOLIO_VERIFICATION_META,
  SKL_CATEGORY_META,
  computeAnalysisDashboard,
  computeClassSummaries,
} from '../../utils/mutabaahAnalysisUtils';
import {
  isHomeObservationSource,
  isSchoolObservationSource,
} from '../../utils/mutabaahHomeUtils';
import {
  deduplicateActiveMutabaahRecords,
  formatShortDayMonth,
  getTodayLocalIso,
} from '../../utils/mutabaahRecapUtils';
import { MUTABAAH_CODE_META } from '../../utils/mutabaahUtils';
import type {
  AcademicYear,
  ClassRoom,
  CurriculumPhase,
  MutabaahFollowUp,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahPortfolioItem,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahReportType,
  MutabaahSklAssessment,
  School,
  SemesterType,
  Student,
} from '../../types';

const REPORT_TYPES: Array<{
  id: MutabaahReportType;
  label: string;
  orientation: 'portrait' | 'landscape';
}> = [
  { id: 'profil_individual', label: '1. Profil Mutaba’ah Individual', orientation: 'portrait' },
  { id: 'portofolio_individual', label: '2. Portofolio Perkembangan Individual', orientation: 'portrait' },
  { id: 'rekap_kelas', label: '3. Rekap Perkembangan Kelas', orientation: 'landscape' },
  { id: 'rekap_fase', label: '4. Rekap per Fase (A/B/C)', orientation: 'landscape' },
  { id: 'laporan_semester', label: '5. Laporan Semester', orientation: 'landscape' },
  { id: 'laporan_tahunan', label: '6. Laporan Tahunan', orientation: 'landscape' },
  { id: 'ringkasan_skl', label: '7. Ringkasan Capaian SKL', orientation: 'landscape' },
  { id: 'rencana_tindak_lanjut', label: '8. Rencana Tindak Lanjut', orientation: 'landscape' },
];

interface MutabaahReportsTabProps {
  school: School | null;
  academicYear: AcademicYear | null;
  defaultSemester: SemesterType;
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  reflections: MutabaahReflection[];
  sklAssessments: MutabaahSklAssessment[];
  followUps: MutabaahFollowUp[];
  portfolioItems: MutabaahPortfolioItem[];
  initialReportType?: MutabaahReportType;
  initialStudentId?: string;
}

export function MutabaahReportsTab({
  school,
  academicYear,
  defaultSemester,
  classes,
  students,
  indicators,
  records,
  homeReports,
  reflections,
  sklAssessments,
  followUps,
  portfolioItems,
  initialReportType,
  initialStudentId,
}: MutabaahReportsTabProps) {
  const [reportType, setReportType] = useState<MutabaahReportType>(
    initialReportType || 'profil_individual'
  );
  const [semester, setSemester] = useState<SemesterType>(defaultSemester);
  const [classId, setClassId] = useState(classes[0]?.id || 'all');
  const [phase, setPhase] = useState<CurriculumPhase>('A');
  const [studentId, setStudentId] = useState(
    initialStudentId || students.find((s) => s.status === 'active')?.id || ''
  );

  useEffect(() => {
    if (initialReportType) setReportType(initialReportType);
    if (initialStudentId) setStudentId(initialStudentId);
  }, [initialReportType, initialStudentId]);

  const activeReportMeta =
    REPORT_TYPES.find((r) => r.id === reportType) || REPORT_TYPES[0];
  const isLandscape = activeReportMeta.orientation === 'landscape';
  const schoolName = school?.name || 'SDN 3 Genteng Wetan';
  const schoolNpsn = school?.npsn || '20525366';
  const printDate = getTodayLocalIso();

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === studentId) || null,
    [students, studentId]
  );
  const selectedClass = useMemo(
    () =>
      selectedStudent
        ? classes.find((c) => c.id === selectedStudent.currentClassId) || null
        : classes.find((c) => c.id === classId) || null,
    [selectedStudent, classes, classId]
  );

  const isAnnual = reportType === 'laporan_tahunan';
  const matchSem = (s: SemesterType) => (isAnnual ? true : s === semester);

  const studentBundle = useMemo(() => {
    if (!selectedStudent) return null;
    const sRecs = deduplicateActiveMutabaahRecords(records).filter(
      (r) => r.studentId === selectedStudent.id && matchSem(r.semester)
    );
    const sHome = sRecs.filter((r) => isHomeObservationSource(r.observationSource));
    const sSchool = sRecs.filter((r) => isSchoolObservationSource(r.observationSource));
    const sReps = homeReports.filter(
      (r) => r.studentId === selectedStudent.id && matchSem(r.semester)
    );
    const sRefs = reflections.filter(
      (r) => r.studentId === selectedStudent.id && matchSem(r.semester)
    );
    const sPorts = portfolioItems.filter(
      (p) => !p.isArchived && p.studentId === selectedStudent.id && matchSem(p.semester)
    );
    const sFollow = followUps.filter(
      (f) => f.studentId === selectedStudent.id && matchSem(f.semester)
    );
    const sSkl = sklAssessments.filter(
      (s) => s.studentId === selectedStudent.id && matchSem(s.semester)
    );
    return {
      sRecs,
      sHome,
      sSchool,
      sReps,
      sRefs,
      sPorts,
      sFollow,
      sSkl,
      m: sRecs.filter((r) => r.achievementCode === 'M').length,
      b: sRecs.filter((r) => r.achievementCode === 'B').length,
      belum: sRecs.filter((r) => r.achievementCode === 'BELUM').length,
    };
  }, [selectedStudent, records, homeReports, reflections, portfolioItems, followUps, sklAssessments, semester, isAnnual]);

  const groupDashboard = useMemo(
    () =>
      computeAnalysisDashboard({
        students,
        classes,
        records,
        homeReports,
        reflections,
        portfolioItems,
        followUps,
        sklAssessments,
        filter: {
          semester: isAnnual ? 'all' : semester,
          phase: reportType === 'rekap_fase' ? phase : 'all',
          classId: reportType === 'rekap_kelas' ? classId : 'all',
          studentQuery: '',
          studentId: 'all',
          category: 'all',
          verificationStatus: 'all',
          dateFrom: '',
          dateTo: '',
        },
      }),
    [students, classes, records, homeReports, reflections, portfolioItems, followUps, sklAssessments, isAnnual, semester, reportType, phase, classId]
  );

  const classSums = useMemo(
    () =>
      computeClassSummaries({
        classes,
        students,
        indicators,
        records,
        homeReports,
        filter: {
          semester: isAnnual ? 'all' : semester,
          phase: reportType === 'rekap_fase' ? phase : 'all',
          classId: reportType === 'rekap_kelas' ? classId : 'all',
        },
      }),
    [classes, students, indicators, records, homeReports, isAnnual, semester, reportType, phase, classId]
  );

  const followUpRows = useMemo(
    () =>
      followUps.filter((f) => {
        if (!matchSem(f.semester)) return false;
        if (classId !== 'all' && reportType === 'rencana_tindak_lanjut' && f.classId !== classId) {
          return false;
        }
        return true;
      }),
    [followUps, semester, isAnnual, classId, reportType]
  );

  const sklRows = useMemo(
    () =>
      sklAssessments.filter((s) => {
        if (!matchSem(s.semester)) return false;
        if (classId !== 'all' && s.classId !== classId) return false;
        return true;
      }),
    [sklAssessments, semester, isAnnual, classId]
  );

  return (
    <div className="space-y-5">
      {/* Controls (hidden when printing) */}
      <div className="print:hidden space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-toska-700" />
            <h2 className="text-sm font-bold text-slate-900">
              Pusat Laporan &amp; Cetak A4 Mutaba&apos;ah Digital
            </h2>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700"
          >
            <Printer className="h-4 w-4" />
            Cetak A4 ({isLandscape ? 'Landscape' : 'Portrait'})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            aria-label="Jenis laporan"
            value={reportType}
            onChange={(e) => setReportType(e.target.value as MutabaahReportType)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm"
          >
            {REPORT_TYPES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>

          {!isAnnual && (
            <select
              aria-label="Semester laporan"
              value={semester}
              onChange={(e) => setSemester(e.target.value as SemesterType)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
            >
              <option value="ganjil">Semester Ganjil</option>
              <option value="genap">Semester Genap</option>
            </select>
          )}

          {(reportType === 'profil_individual' || reportType === 'portofolio_individual') && (
            <select
              aria-label="Pilih peserta didik laporan"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
            >
              {students
                .slice()
                .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} (Kelas {s.currentGrade})
                  </option>
                ))}
            </select>
          )}

          {reportType === 'rekap_fase' && (
            <select
              aria-label="Pilih fase laporan"
              value={phase}
              onChange={(e) => setPhase(e.target.value as CurriculumPhase)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
            >
              <option value="A">Fase A (Kelas I &amp; II)</option>
              <option value="B">Fase B (Kelas III &amp; IV)</option>
              <option value="C">Fase C (Kelas V &amp; VI)</option>
            </select>
          )}

          {(reportType === 'rekap_kelas' ||
            reportType === 'ringkasan_skl' ||
            reportType === 'rencana_tindak_lanjut') && (
            <select
              aria-label="Pilih kelas laporan"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
            >
              {reportType !== 'rekap_kelas' && <option value="all">Semua Kelas</option>}
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Fase {c.phase})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <article
        className={`print-only-document ${
          isLandscape ? 'print-landscape' : ''
        } rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 space-y-5 text-xs text-slate-900`}
      >
        {/* Official School Header */}
        <header className="border-b-2 border-slate-800 pb-3 text-center space-y-0.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
            Pendidikan Agama Islam &amp; Budi Pekerti · Mutaba&apos;ah Digital
          </p>
          <h3 className="text-lg font-bold tracking-tight uppercase">{schoolName}</h3>
          <p className="text-[11px] text-slate-600">
            NPSN: {schoolNpsn}
            {school?.address ? ` · ${school.address}` : ''}
          </p>
          <p className="pt-1.5 text-sm font-bold text-slate-900 uppercase">
            {activeReportMeta.label.replace(/^\d+\.\s*/, '')}
          </p>
          <p className="text-[11px] text-slate-600">
            Tahun Ajaran {academicYear?.name || '-'} ·{' '}
            {isAnnual ? 'Tahunan (Ganjil & Genap)' : `Semester ${semester === 'ganjil' ? 'Ganjil' : 'Genap'}`} ·
            Tanggal Cetak: {printDate}
          </p>
        </header>

        {/* Individual Profile / Portfolio */}
        {(reportType === 'profil_individual' || reportType === 'portofolio_individual') &&
          selectedStudent &&
          studentBundle && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg border border-slate-300 p-3 print-avoid-break">
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">Nama Peserta Didik</p>
                  <p className="font-bold">{selectedStudent.fullName}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">NIS / NISN</p>
                  <p className="font-medium">
                    {selectedStudent.nis || '-'} / {selectedStudent.nisn || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">Kelas / Fase</p>
                  <p className="font-medium">
                    {selectedClass?.name || `Kelas ${selectedStudent.currentGrade}`} / Fase{' '}
                    {selectedClass?.phase || (selectedStudent.currentGrade <= 2 ? 'A' : selectedStudent.currentGrade <= 4 ? 'B' : 'C')}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">Orang Tua / Wali</p>
                  <p className="font-medium">{selectedStudent.guardianName || '-'}</p>
                </div>
              </div>

              <section className="print-avoid-break space-y-1.5">
                <h4 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-1">
                  A. Ringkasan Pemantauan (Kualitatif, Tanpa Nilai Angka)
                </h4>
                <table className="w-full border-collapse border border-slate-300">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-300 px-2 py-1 text-left">Catatan Rumah</th>
                      <th className="border border-slate-300 px-2 py-1 text-left">Catatan Sekolah</th>
                      <th className="border border-slate-300 px-2 py-1 text-center">Mandiri (M)</th>
                      <th className="border border-slate-300 px-2 py-1 text-center">Bimbingan (B)</th>
                      <th className="border border-slate-300 px-2 py-1 text-center">Belum (–)</th>
                      <th className="border border-slate-300 px-2 py-1 text-center">Refleksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 px-2 py-1.5">{studentBundle.sHome.length}</td>
                      <td className="border border-slate-300 px-2 py-1.5">{studentBundle.sSchool.length}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{studentBundle.m}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{studentBundle.b}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{studentBundle.belum}</td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">{studentBundle.sRefs.length}</td>
                    </tr>
                  </tbody>
                </table>
                <p className="text-[10px] text-slate-600">
                  Catatan: Data yang belum dipantau tidak dicatat sebagai belum terlaksana.
                </p>
              </section>

              <section className="print-avoid-break space-y-1.5">
                <h4 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-1">
                  B. Capaian SKL PAI yang Ditetapkan Guru
                </h4>
                {studentBundle.sSkl.length === 0 ? (
                  <p className="text-slate-600">Belum ditetapkan pada periode ini.</p>
                ) : (
                  studentBundle.sSkl.map((skl) => (
                    <div key={skl.id} className="border border-slate-300 rounded p-2 space-y-0.5">
                      <p className="font-bold">
                        Semester {skl.semester === 'ganjil' ? 'Ganjil' : 'Genap'}:{' '}
                        {skl.finalCategory} — {SKL_CATEGORY_META[skl.finalCategory].label}
                      </p>
                      <p>{skl.teacherRationale}</p>
                    </div>
                  ))
                )}
              </section>

              <section className="space-y-1.5">
                <h4 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-1">
                  C. Refleksi Peserta Didik &amp; Pembinaan
                </h4>
                {studentBundle.sRefs.length === 0 && studentBundle.sFollow.length === 0 ? (
                  <p className="text-slate-600">Belum ada refleksi atau catatan pembinaan pada periode ini.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {studentBundle.sRefs.map((ref) => (
                      <li key={ref.id} className="border border-slate-200 rounded p-2 print-avoid-break">
                        <p className="font-semibold">
                          Refleksi Pekan {formatShortDayMonth(ref.weekStart)}–{formatShortDayMonth(ref.weekEnd)}
                        </p>
                        {ref.goodHabit && <p>Kebiasaan baik: {ref.goodHabit}</p>}
                        {ref.nextWeekStep && <p>Langkah berikutnya: {ref.nextWeekStep}</p>}
                      </li>
                    ))}
                    {studentBundle.sFollow.map((fu) => (
                      <li key={fu.id} className="border border-slate-200 rounded p-2 print-avoid-break">
                        <p className="font-semibold">
                          Pembinaan ({FOLLOW_UP_NEED_META[fu.needType].label})
                        </p>
                        <p>{fu.finding} — Rencana: {fu.coachingPlan}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {reportType === 'portofolio_individual' && (
                <>
                  <section className="space-y-1.5 print:break-before-page">
                    <h4 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-1">
                      D. Riwayat Pengamatan Mutaba&apos;ah (Rumah &amp; Sekolah)
                    </h4>
                    {studentBundle.sRecs.length === 0 ? (
                      <p className="text-slate-600">Data pengamatan belum tersedia.</p>
                    ) : (
                      <table className="w-full border-collapse border border-slate-300 text-[11px]">
                        <thead className="bg-slate-100">
                          <tr>
                            <th className="border border-slate-300 px-2 py-1 text-left">Tanggal</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Indikator</th>
                            <th className="border border-slate-300 px-2 py-1 text-center">Lokasi</th>
                            <th className="border border-slate-300 px-2 py-1 text-center">Kode</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Catatan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {studentBundle.sRecs.slice(0, 60).map((r) => (
                            <tr key={r.id}>
                              <td className="border border-slate-300 px-2 py-1 whitespace-nowrap">{r.date}</td>
                              <td className="border border-slate-300 px-2 py-1">{r.indicatorLabel}</td>
                              <td className="border border-slate-300 px-2 py-1 text-center capitalize">{r.location}</td>
                              <td className="border border-slate-300 px-2 py-1 text-center font-bold">
                                {MUTABAAH_CODE_META[r.achievementCode].symbol}
                              </td>
                              <td className="border border-slate-300 px-2 py-1">{r.notes || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </section>

                  <section className="space-y-1.5 print-avoid-break">
                    <h4 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-1">
                      E. Daftar Bukti Pendukung Portofolio
                    </h4>
                    {studentBundle.sPorts.length === 0 ? (
                      <p className="text-slate-600">Belum ada bukti pendukung tambahan yang dicatat.</p>
                    ) : (
                      <table className="w-full border-collapse border border-slate-300 text-[11px]">
                        <thead className="bg-slate-100">
                          <tr>
                            <th className="border border-slate-300 px-2 py-1 text-left">Tanggal</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Judul</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Jenis</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Sumber</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {studentBundle.sPorts.map((p) => (
                            <tr key={p.id}>
                              <td className="border border-slate-300 px-2 py-1 whitespace-nowrap">{p.date}</td>
                              <td className="border border-slate-300 px-2 py-1">{p.title}</td>
                              <td className="border border-slate-300 px-2 py-1">
                                {PORTFOLIO_EVIDENCE_LABELS[p.evidenceType]}
                              </td>
                              <td className="border border-slate-300 px-2 py-1">{p.source}</td>
                              <td className="border border-slate-300 px-2 py-1">
                                {PORTFOLIO_VERIFICATION_META[p.verificationStatus].label}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </section>
                </>
              )}
            </div>
          )}

        {/* Group / Class / Phase / Semester / Annual Recap */}
        {(reportType === 'rekap_kelas' ||
          reportType === 'rekap_fase' ||
          reportType === 'laporan_semester' ||
          reportType === 'laporan_tahunan') && (
          <div className="space-y-4">
            <table className="w-full border-collapse border border-slate-300 text-[11px]">
              <thead className="bg-slate-100">
                <tr>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">No</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Nama Peserta Didik</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Kelas</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">Rumah</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">Sekolah</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">M / B / –</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">Refleksi</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">SKL</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Keterangan Data</th>
                </tr>
              </thead>
              <tbody>
                {groupDashboard.studentSummaries.map((row, idx) => (
                  <tr key={row.student.id}>
                    <td className="border border-slate-300 px-2 py-1">{idx + 1}</td>
                    <td className="border border-slate-300 px-2 py-1 font-medium">{row.student.fullName}</td>
                    <td className="border border-slate-300 px-2 py-1">{row.classRoom?.name || `Kelas ${row.student.currentGrade}`}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center">{row.homeCount}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center">{row.schoolCount}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center">
                      {row.totalMonitored > 0
                        ? `${row.mandiriCount} / ${row.bimbinganCount} / ${row.belumCount}`
                        : '–'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center">{row.reflectionCount}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-bold">
                      {row.sklAssessment?.finalCategory || '-'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">
                      {!row.hasRecords
                        ? 'Data belum tersedia'
                        : row.needsMentoring
                        ? 'Perlu pendampingan'
                        : row.isAdequateData
                        ? 'Memadai'
                        : 'Perlu pengamatan lanjut'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {classSums.length > 0 && (
              <div className="space-y-2 print-avoid-break">
                <h4 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-1">
                  Ringkasan Pembinaan Kelas (Bukan Peringkat)
                </h4>
                {classSums.map((cs) => (
                  <p key={cs.classRoom.id} className="text-[11px]">
                    <strong>{cs.classRoom.name}:</strong> {cs.sharedCoachingNeed}{' '}
                    {cs.parentCommunicationNeed}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SKL Summary */}
        {reportType === 'ringkasan_skl' && (
          <table className="w-full border-collapse border border-slate-300 text-[11px]">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Nama Peserta Didik</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Kelas / Fase</th>
                <th className="border border-slate-300 px-2 py-1.5 text-center">Rekomendasi Awal</th>
                <th className="border border-slate-300 px-2 py-1.5 text-center">Kategori Akhir Guru</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Pertimbangan Guru</th>
              </tr>
            </thead>
            <tbody>
              {sklRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-slate-300 px-2 py-3 text-center text-slate-500">
                    Belum ada penetapan capaian SKL pada periode ini.
                  </td>
                </tr>
              ) : (
                sklRows.map((s) => (
                  <tr key={s.id}>
                    <td className="border border-slate-300 px-2 py-1 font-medium">{s.studentName}</td>
                    <td className="border border-slate-300 px-2 py-1">{s.className} / Fase {s.phase}</td>
                    <td className="border border-slate-300 px-2 py-1 text-center">
                      {s.recommendedCategory === 'belum_memadai' ? 'Belum Memadai' : s.recommendedCategory}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 text-center font-bold">
                      {s.finalCategory} ({SKL_CATEGORY_META[s.finalCategory].label})
                    </td>
                    <td className="border border-slate-300 px-2 py-1">{s.teacherRationale}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* Follow-up Plan */}
        {reportType === 'rencana_tindak_lanjut' && (
          <table className="w-full border-collapse border border-slate-300 text-[11px]">
            <thead className="bg-slate-100">
              <tr>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Peserta Didik</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Kelas</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Kebutuhan</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Rencana Pembinaan</th>
                <th className="border border-slate-300 px-2 py-1.5 text-left">Target / Status</th>
              </tr>
            </thead>
            <tbody>
              {followUpRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-slate-300 px-2 py-3 text-center text-slate-500">
                    Belum ada rencana tindak lanjut pada periode ini.
                  </td>
                </tr>
              ) : (
                followUpRows.map((f) => (
                  <tr key={f.id}>
                    <td className="border border-slate-300 px-2 py-1 font-medium">{f.studentName}</td>
                    <td className="border border-slate-300 px-2 py-1">{f.className}</td>
                    <td className="border border-slate-300 px-2 py-1">
                      {FOLLOW_UP_NEED_META[f.needType].label}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">{f.coachingPlan}</td>
                    <td className="border border-slate-300 px-2 py-1">
                      {f.targetDate || '-'} · {FOLLOW_UP_STATUS_META[f.status].label}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* Signatures */}
        <footer className="grid grid-cols-2 gap-8 pt-6 print-avoid-break text-center text-xs">
          <div className="space-y-12">
            <div>
              <p>Mengetahui,</p>
              <p className="font-semibold">Kepala {schoolName}</p>
            </div>
            <div>
              <p className="font-bold underline">
                {school?.headmasterName || '........................................'}
              </p>
              <p className="text-[11px] text-slate-600">
                NIP. {school?.headmasterNip || '........................'}
              </p>
            </div>
          </div>
          <div className="space-y-12">
            <div>
              <p>Genteng Wetan, {printDate}</p>
              <p className="font-semibold">Guru PAI &amp; Budi Pekerti</p>
            </div>
            <div>
              <p className="font-bold underline">
                {school?.paiTeacherName || '........................................'}
              </p>
              <p className="text-[11px] text-slate-600">
                NIP. {school?.paiTeacherNip || '........................'}
              </p>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
