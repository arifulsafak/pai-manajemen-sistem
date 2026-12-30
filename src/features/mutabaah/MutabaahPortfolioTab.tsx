import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  History,
  Lock,
  Plus,
  Printer,
  User,
} from 'lucide-react';
import { EmptyState, LoadingState } from '../../components/StateViews';
import { listEnrollmentsForStudent } from '../../repositories/studentRepository';
import { loadLongitudinalMutabaahForStudent } from '../../repositories/mutabaahAnalysisRepository';
import {
  FOLLOW_UP_NEED_META,
  FOLLOW_UP_STATUS_META,
  PORTFOLIO_EVIDENCE_LABELS,
  PORTFOLIO_VERIFICATION_META,
  SKL_CATEGORY_META,
  buildLongitudinalStudentHistory,
  validatePortfolioItemInput,
} from '../../utils/mutabaahAnalysisUtils';
import {
  HOME_REPORT_STATUS_META,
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
  Enrollment,
  MutabaahFollowUp,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahPortfolioEvidenceType,
  MutabaahPortfolioItem,
  MutabaahPortfolioVerificationStatus,
  MutabaahRecord,
  MutabaahReflection,
  MutabaahSklAssessment,
  SemesterType,
  Student,
} from '../../types';

type ProfileViewMode = 'semester' | 'year' | 'longitudinal';

interface MutabaahPortfolioTabProps {
  schoolId: string;
  academicYears: AcademicYear[];
  currentAcademicYearId: string;
  defaultSemester: SemesterType;
  isHistoricalYear: boolean;
  isAdmin: boolean;
  canWrite: boolean;
  isOnline: boolean;
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  reflections: MutabaahReflection[];
  sklAssessments: MutabaahSklAssessment[];
  followUps: MutabaahFollowUp[];
  portfolioItems: MutabaahPortfolioItem[];
  initialStudentId?: string;
  onCreatePortfolioItem: (params: {
    semester: SemesterType;
    classRoom: ClassRoom;
    student: Student;
    indicatorId: string;
    indicatorLabel: string;
    date: string;
    evidenceType: MutabaahPortfolioEvidenceType;
    source: string;
    title: string;
    summary: string;
    evidenceUrl: string;
    verificationStatus: MutabaahPortfolioVerificationStatus;
  }) => Promise<void>;
  onUpdateVerification: (params: {
    item: MutabaahPortfolioItem;
    verificationStatus: MutabaahPortfolioVerificationStatus;
  }) => Promise<void>;
  onJumpToPrint: (studentId: string, reportType: 'profil_individual' | 'portofolio_individual') => void;
}

export function MutabaahPortfolioTab({
  schoolId,
  academicYears,
  currentAcademicYearId,
  defaultSemester,
  isHistoricalYear,
  isAdmin,
  canWrite,
  isOnline,
  classes,
  students,
  indicators,
  records,
  homeReports,
  reflections,
  sklAssessments,
  followUps,
  portfolioItems,
  initialStudentId,
  onCreatePortfolioItem,
  onUpdateVerification,
  onJumpToPrint,
}: MutabaahPortfolioTabProps) {
  const [statusScope, setStatusScope] = useState<'active' | 'all'>('active');
  const [selectedStudentId, setSelectedStudentId] = useState(
    initialStudentId || students.find((s) => s.status === 'active')?.id || students[0]?.id || ''
  );
  const [viewMode, setViewMode] = useState<ProfileViewMode>('semester');
  const [semesterFilter, setSemesterFilter] = useState<SemesterType>(defaultSemester);

  // Longitudinal state loaded lazily only when user switches to 'longitudinal'
  const [longLoading, setLongLoading] = useState(false);
  const [longError, setLongError] = useState('');
  const [longData, setLongData] = useState<{
    enrollments: Enrollment[];
    records: MutabaahRecord[];
    homeReports: MutabaahHomeReport[];
    reflections: MutabaahReflection[];
    sklAssessments: MutabaahSklAssessment[];
    followUps: MutabaahFollowUp[];
    portfolioItems: MutabaahPortfolioItem[];
  } | null>(null);

  // Add portfolio evidence form
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [pfTitle, setPfTitle] = useState('');
  const [pfDate, setPfDate] = useState(getTodayLocalIso());
  const [pfType, setPfType] = useState<MutabaahPortfolioEvidenceType>('bukti_pendukung');
  const [pfSource, setPfSource] = useState('Guru PAI');
  const [pfIndicatorId, setPfIndicatorId] = useState('');
  const [pfSummary, setPfSummary] = useState('');
  const [pfUrl, setPfUrl] = useState('');
  const [pfVerify, setPfVerify] = useState<MutabaahPortfolioVerificationStatus>('diperiksa');

  const editable = canWrite && isOnline && (!isHistoricalYear || isAdmin);

  useEffect(() => {
    if (initialStudentId) setSelectedStudentId(initialStudentId);
  }, [initialStudentId]);

  const studentChoices = useMemo(() => {
    return students
      .filter((s) => (statusScope === 'active' ? s.status === 'active' : true))
      .sort((a, b) => {
        if (a.currentGrade !== b.currentGrade) return a.currentGrade - b.currentGrade;
        return a.fullName.localeCompare(b.fullName, 'id');
      });
  }, [students, statusScope]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  const selectedClass = useMemo(
    () =>
      selectedStudent
        ? classes.find((c) => c.id === selectedStudent.currentClassId) || null
        : null,
    [selectedStudent, classes]
  );

  const activeYearObj = academicYears.find((y) => y.id === currentAcademicYearId);

  // Load longitudinal history on demand to stay quota-friendly on Spark Plan
  useEffect(() => {
    if (viewMode !== 'longitudinal' || !selectedStudentId || !schoolId) return;
    let cancelled = false;
    setLongLoading(true);
    setLongError('');
    Promise.all([
      listEnrollmentsForStudent(schoolId, selectedStudentId),
      loadLongitudinalMutabaahForStudent(schoolId, selectedStudentId),
    ])
      .then(([enrollments, history]) => {
        if (cancelled) return;
        setLongData({ enrollments, ...history });
      })
      .catch((err) => {
        if (cancelled) return;
        setLongError(err instanceof Error ? err.message : 'Gagal memuat riwayat lintas tahun.');
      })
      .finally(() => {
        if (!cancelled) setLongLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode, selectedStudentId, schoolId]);

  // Scoped current-year profile data
  const profileData = useMemo(() => {
    if (!selectedStudent) return null;
    const matchSem = (sem: SemesterType) =>
      viewMode === 'year' ? true : sem === semesterFilter;

    const sRecords = deduplicateActiveMutabaahRecords(records).filter(
      (r) => r.studentId === selectedStudent.id && matchSem(r.semester)
    );
    const homeRecords = sRecords.filter((r) => isHomeObservationSource(r.observationSource));
    const schoolRecords = sRecords.filter((r) => isSchoolObservationSource(r.observationSource));
    const sReports = homeReports.filter(
      (r) => r.studentId === selectedStudent.id && matchSem(r.semester)
    );
    const sRefs = reflections.filter(
      (r) => r.studentId === selectedStudent.id && matchSem(r.semester)
    );
    const sFollowUps = followUps.filter(
      (f) => f.studentId === selectedStudent.id && matchSem(f.semester)
    );
    const sPortfolio = portfolioItems.filter(
      (p) => !p.isArchived && p.studentId === selectedStudent.id && matchSem(p.semester)
    );
    const sSkl = sklAssessments.filter(
      (s) => s.studentId === selectedStudent.id && matchSem(s.semester)
    );

    return {
      sRecords,
      homeRecords,
      schoolRecords,
      sReports,
      sRefs,
      sFollowUps,
      sPortfolio,
      sSkl,
      mandiriCount: sRecords.filter((r) => r.achievementCode === 'M').length,
      bimbinganCount: sRecords.filter((r) => r.achievementCode === 'B').length,
      belumCount: sRecords.filter((r) => r.achievementCode === 'BELUM').length,
      verifiedCount: sReports.filter((r) => r.status === 'terverifikasi').length,
    };
  }, [selectedStudent, records, homeReports, reflections, followUps, portfolioItems, sklAssessments, viewMode, semesterFilter]);

  const longitudinal = useMemo(() => {
    if (!longData || !selectedStudent) return null;
    return buildLongitudinalStudentHistory({
      studentId: selectedStudent.id,
      currentAcademicYearId,
      academicYears,
      ...longData,
    });
  }, [longData, selectedStudent, currentAcademicYearId, academicYears]);

  async function handleAddPortfolio(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudent || !selectedClass || !editable) return;
    setFormError('');
    const check = validatePortfolioItemInput({
      studentId: selectedStudent.id,
      title: pfTitle,
      date: pfDate,
      source: pfSource,
      summary: pfSummary,
      evidenceUrl: pfUrl,
    });
    if (!check.valid) {
      setFormError(Object.values(check.errors)[0]);
      return;
    }

    const ind = indicators.find((i) => i.id === pfIndicatorId);
    setSaving(true);
    try {
      await onCreatePortfolioItem({
        semester: semesterFilter,
        classRoom: selectedClass,
        student: selectedStudent,
        indicatorId: ind?.id || '',
        indicatorLabel: ind?.label || '',
        date: pfDate,
        evidenceType: pfType,
        source: pfSource,
        title: pfTitle,
        summary: pfSummary,
        evidenceUrl: pfUrl,
        verificationStatus: pfVerify,
      });
      setPfTitle('');
      setPfSummary('');
      setPfUrl('');
      setAddOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menambah bukti portofolio.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Selector & Mode Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Status peserta didik"
            value={statusScope}
            onChange={(e) => setStatusScope(e.target.value as 'active' | 'all')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
          >
            <option value="active">Siswa Aktif</option>
            <option value="all">Semua (Termasuk Lulus/Pindah)</option>
          </select>
          <select
            aria-label="Pilih profil peserta didik"
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium min-w-[220px]"
          >
            {studentChoices.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} (Kelas {s.currentGrade}
                {s.status !== 'active' ? ` · ${s.status}` : ''})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'semester' as const, label: 'Per Semester' },
            { id: 'year' as const, label: 'Per Tahun Ajaran' },
            { id: 'longitudinal' as const, label: 'Riwayat Kelas 1–6' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === m.id
                  ? 'bg-toska-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
          {viewMode === 'semester' && (
            <select
              aria-label="Pilih semester portofolio"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value as SemesterType)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>
          )}
        </div>
      </div>

      {!selectedStudent ? (
        <EmptyState
          icon={<User className="h-5 w-5" />}
          title="Belum ada peserta didik dipilih"
          description="Pilih peserta didik untuk melihat profil perkembangan dan portofolio Mutaba'ah."
        />
      ) : (
        <>
          {/* 1. Identity Card + Quick Print */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-toska-50 border border-toska-200 px-2.5 py-0.5 text-[11px] font-semibold text-toska-800">
                  {selectedClass?.name || `Kelas ${selectedStudent.currentGrade}`} · Fase{' '}
                  {selectedClass?.phase || (selectedStudent.currentGrade <= 2 ? 'A' : selectedStudent.currentGrade <= 4 ? 'B' : 'C')}
                </span>
                <span className="text-xs text-slate-500">
                  TA {activeYearObj?.name || currentAcademicYearId}
                </span>
                {selectedStudent.status !== 'active' && (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    Arsip: {selectedStudent.status}
                  </span>
                )}
              </div>
              <h2 className="text-lg font-bold text-slate-900">{selectedStudent.fullName}</h2>
              <p className="text-xs text-slate-500">
                NIS: {selectedStudent.nis || '-'} · NISN: {selectedStudent.nisn || '-'} · Wali: {selectedStudent.guardianName || '-'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onJumpToPrint(selectedStudent.id, 'profil_individual')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Profil
              </button>
              <button
                type="button"
                onClick={() => onJumpToPrint(selectedStudent.id, 'portofolio_individual')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3 py-2 text-xs font-semibold text-white hover:bg-toska-700"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Portofolio
              </button>
            </div>
          </div>

          {/* ---------------- LONGITUDINAL VIEW (KELAS 1–6) ---------------- */}
          {viewMode === 'longitudinal' ? (
            <div className="space-y-4">
              {longLoading ? (
                <LoadingState message="Memuat riwayat perkembangan Kelas 1–6..." />
              ) : longError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
                  {longError}
                </div>
              ) : !longitudinal || longitudinal.entries.length === 0 ? (
                <EmptyState
                  icon={<History className="h-5 w-5" />}
                  title="Belum ada riwayat lintas tahun ajaran"
                  description="Portofolio dari tahun sebelumnya akan tampil otomatis di sini dan tidak terhapus saat peserta didik naik kelas."
                />
              ) : (
                <>
                  {longitudinal.phaseChangedWarning && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <p>
                        Peserta didik memiliki catatan lintas <strong>Fase A/B/C</strong>. Karena indikator dan konteks pengamatan berubah antar fase, jangan membandingkan kategori SKL antar tahun secara mekanis.
                      </p>
                    </div>
                  )}

                  <div className="space-y-3">
                    {longitudinal.entries.map((entry) => (
                      <article
                        key={entry.academicYearId}
                        className={`rounded-2xl border p-4 space-y-3 text-xs ${
                          entry.isHistorical
                            ? 'border-slate-300 bg-slate-50/70'
                            : 'border-toska-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                              TA {entry.academicYearName} · {entry.className}
                              {entry.grade ? ` (Kelas ${entry.grade})` : ''}
                              {entry.phase ? ` · Fase ${entry.phase}` : ''}
                            </h3>
                            {entry.isHistorical && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                <Lock className="h-3 w-3" />
                                Historis (Arsip)
                              </span>
                            )}
                          </div>
                          <div className="flex gap-1.5">
                            {(['ganjil', 'genap'] as SemesterType[]).map((sem) => {
                              const skl = entry.sklBySemester[sem];
                              if (!skl) return null;
                              return (
                                <span
                                  key={sem}
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${SKL_CATEGORY_META[skl.finalCategory].className}`}
                                >
                                  SKL {sem === 'ganjil' ? 'Gjl' : 'Gnp'}: {skl.finalCategory}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                          <div className="rounded-lg bg-white border border-slate-200 p-2">
                            <p className="text-[11px] text-slate-500">Catatan</p>
                            <p className="font-bold text-slate-900 tabular-nums">{entry.recordCount}</p>
                          </div>
                          <div className="rounded-lg bg-white border border-slate-200 p-2">
                            <p className="text-[11px] text-slate-500">Rumah / Sek.</p>
                            <p className="font-bold text-slate-900 tabular-nums">
                              {entry.homeCount} / {entry.schoolCount}
                            </p>
                          </div>
                          <div className="rounded-lg bg-white border border-slate-200 p-2">
                            <p className="text-[11px] text-slate-500">M / B / –</p>
                            <p className="font-bold text-slate-900 tabular-nums">
                              {entry.mandiriCount} / {entry.bimbinganCount} / {entry.belumCount}
                            </p>
                          </div>
                          <div className="rounded-lg bg-white border border-slate-200 p-2">
                            <p className="text-[11px] text-slate-500">Refleksi</p>
                            <p className="font-bold text-slate-900 tabular-nums">{entry.reflectionCount}</p>
                          </div>
                          <div className="rounded-lg bg-white border border-slate-200 p-2">
                            <p className="text-[11px] text-slate-500">Bukti Portofolio</p>
                            <p className="font-bold text-slate-900 tabular-nums">{entry.portfolioCount}</p>
                          </div>
                        </div>

                        {entry.indicatorsUsed.length > 0 && (
                          <p className="text-slate-600">
                            <strong>Indikator historis yang digunakan:</strong>{' '}
                            {entry.indicatorsUsed.slice(0, 6).join(', ')}
                            {entry.indicatorsUsed.length > 6
                              ? ` (+${entry.indicatorsUsed.length - 6} lainnya)`
                              : ''}
                          </p>
                        )}
                      </article>
                    ))}
                  </div>
                </>
              )}
            </div>
          ) : profileData ? (
            /* ---------------- SEMESTER / YEAR PROFILE (11 SECTIONS) ---------------- */
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[11px] text-slate-500">Monitoring Rumah</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums">{profileData.homeRecords.length}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[11px] text-slate-500">Monitoring Sekolah</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums">{profileData.schoolRecords.length}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[11px] text-slate-500">M / B / –</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums mt-1">
                    {profileData.mandiriCount} / {profileData.bimbinganCount} / {profileData.belumCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[11px] text-slate-500">Laporan Terverifikasi</p>
                  <p className="text-xl font-bold text-toska-800 tabular-nums">{profileData.verifiedCount}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[11px] text-slate-500">Kategori SKL</p>
                  <p className="text-base font-bold text-slate-900 mt-1">
                    {profileData.sSkl.length > 0
                      ? profileData.sSkl.map((s) => `${s.finalCategory}`).join(', ')
                      : 'Belum ditetapkan'}
                  </p>
                </div>
              </div>

              {/* SKL & Verification */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">Kategori Perkembangan SKL</h3>
                  {profileData.sSkl.length === 0 ? (
                    <p className="text-slate-500">Belum ada penetapan SKL dari guru pada periode ini.</p>
                  ) : (
                    profileData.sSkl.map((skl) => (
                      <div key={skl.id} className="rounded-xl border border-slate-200 p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            Semester {skl.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
                          </span>
                          <span className={`rounded-full border px-2 py-0.5 font-bold ${SKL_CATEGORY_META[skl.finalCategory].className}`}>
                            {skl.finalCategory} · {SKL_CATEGORY_META[skl.finalCategory].label}
                          </span>
                        </div>
                        <p className="text-slate-700">{skl.teacherRationale}</p>
                        <p className="text-[11px] text-slate-500">Ditetapkan oleh {skl.decidedByName}</p>
                      </div>
                    ))
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">Catatan Verifikasi Laporan Rumah</h3>
                  {profileData.sReports.length === 0 ? (
                    <p className="text-slate-500">Belum ada laporan mingguan rumah pada periode ini.</p>
                  ) : (
                    profileData.sReports.slice(0, 6).map((rep) => {
                      const st = HOME_REPORT_STATUS_META[rep.status];
                      return (
                        <div key={rep.id} className="rounded-lg bg-slate-50 p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-800">
                              Pekan {formatShortDayMonth(rep.weekStart)}–{formatShortDayMonth(rep.weekEnd)}
                            </span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.className}`}>
                              {st.shortLabel}
                            </span>
                          </div>
                          {rep.summaryNotes && <p className="text-slate-600">{rep.summaryNotes}</p>}
                          {rep.clarificationNote && (
                            <p className="text-amber-800">Catatan guru: {rep.clarificationNote}</p>
                          )}
                        </div>
                      );
                    })
                  )}
                </section>
              </div>

              {/* Home vs School Records */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">Riwayat Monitoring Rumah (Utama)</h3>
                  {profileData.homeRecords.length === 0 ? (
                    <p className="text-slate-500">Data monitoring rumah belum tersedia pada periode ini.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                      {profileData.homeRecords.slice(0, 25).map((r) => (
                        <div key={r.id} className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5">
                          <div>
                            <p className="font-medium text-slate-800">{r.indicatorLabel}</p>
                            <p className="text-[11px] text-slate-500">{r.date}{r.notes ? ` · ${r.notes}` : ''}</p>
                          </div>
                          <span className="font-bold text-toska-800 shrink-0">
                            {MUTABAAH_CODE_META[r.achievementCode].symbol}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">Riwayat Monitoring Sekolah (Pendukung)</h3>
                  {profileData.schoolRecords.length === 0 ? (
                    <p className="text-slate-500">Belum ada pengamatan pendukung dari sekolah.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                      {profileData.schoolRecords.slice(0, 25).map((r) => (
                        <div key={r.id} className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5">
                          <div>
                            <p className="font-medium text-slate-800">{r.indicatorLabel}</p>
                            <p className="text-[11px] text-slate-500">{r.date}{r.notes ? ` · ${r.notes}` : ''}</p>
                          </div>
                          <span className="font-bold text-blue-800 shrink-0">
                            {MUTABAAH_CODE_META[r.achievementCode].symbol}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Reflections & Follow-Ups */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">Refleksi Peserta Didik</h3>
                  {profileData.sRefs.length === 0 ? (
                    <p className="text-slate-500">Belum ada refleksi tercatat.</p>
                  ) : (
                    profileData.sRefs.map((ref) => (
                      <div key={ref.id} className="rounded-lg bg-toska-50/40 border border-toska-100 p-2.5 space-y-1">
                        <p className="text-[11px] font-semibold text-toska-900">
                          Pekan {formatShortDayMonth(ref.weekStart)}–{formatShortDayMonth(ref.weekEnd)}
                        </p>
                        {ref.goodHabit && <p><strong>Baik:</strong> {ref.goodHabit}</p>}
                        {ref.needsImprovement && <p><strong>Perbaikan:</strong> {ref.needsImprovement}</p>}
                        {ref.nextWeekStep && <p><strong>Langkah depan:</strong> {ref.nextWeekStep}</p>}
                      </div>
                    ))
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">Catatan Pembinaan &amp; Tindak Lanjut</h3>
                  {profileData.sFollowUps.length === 0 ? (
                    <p className="text-slate-500">Belum ada catatan pembinaan khusus.</p>
                  ) : (
                    profileData.sFollowUps.map((fu) => (
                      <div key={fu.id} className="rounded-lg border border-slate-200 p-2.5 space-y-1">
                        <div className="flex flex-wrap gap-1.5">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${FOLLOW_UP_NEED_META[fu.needType].className}`}>
                            {FOLLOW_UP_NEED_META[fu.needType].label}
                          </span>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${FOLLOW_UP_STATUS_META[fu.status].className}`}>
                            {FOLLOW_UP_STATUS_META[fu.status].label}
                          </span>
                        </div>
                        <p className="text-slate-700">{fu.finding}</p>
                        <p className="text-slate-600">Rencana: {fu.coachingPlan}</p>
                      </div>
                    ))
                  )}
                </section>
              </div>

              {/* Curated Portfolio Evidence */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Portofolio Bukti Pendukung</h3>
                    <p className="text-[11px] text-slate-500">
                      Rekap mingguan/bulanan/semester terhimpun otomatis di atas. Tambahkan bukti pendukung atau tautan aman HTTP(S) bila diperlukan.
                    </p>
                  </div>
                  {editable && (
                    <button
                      type="button"
                      onClick={() => setAddOpen((o) => !o)}
                      className="inline-flex items-center gap-1 rounded-lg bg-toska-600 px-3 py-1.5 font-semibold text-white hover:bg-toska-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Bukti
                    </button>
                  )}
                </div>

                {addOpen && (
                  <form
                    onSubmit={handleAddPortfolio}
                    className="rounded-xl border border-toska-200 bg-toska-50/40 p-3.5 space-y-3"
                  >
                    {formError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">
                        {formError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        maxLength={160}
                        value={pfTitle}
                        onChange={(e) => setPfTitle(e.target.value)}
                        placeholder="Judul bukti portofolio..."
                        className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="date"
                        value={pfDate}
                        onChange={(e) => setPfDate(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <select
                        value={pfType}
                        onChange={(e) => setPfType(e.target.value as MutabaahPortfolioEvidenceType)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      >
                        {Object.entries(PORTFOLIO_EVIDENCE_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={80}
                        value={pfSource}
                        onChange={(e) => setPfSource(e.target.value)}
                        placeholder="Sumber (Guru PAI / Orang Tua)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <select
                        value={pfVerify}
                        onChange={(e) =>
                          setPfVerify(e.target.value as MutabaahPortfolioVerificationStatus)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="belum_diperiksa">Belum Diperiksa</option>
                        <option value="diperiksa">Sudah Diperiksa</option>
                        <option value="terverifikasi">Terverifikasi</option>
                      </select>
                      <select
                        value={pfIndicatorId}
                        onChange={(e) => setPfIndicatorId(e.target.value)}
                        className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="">Indikator terkait (opsional)</option>
                        {indicators.filter((i) => i.isActive).map((i) => (
                          <option key={i.id} value={i.id}>
                            Fase {i.phase} · {i.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="url"
                        maxLength={500}
                        value={pfUrl}
                        onChange={(e) => setPfUrl(e.target.value)}
                        placeholder="Tautan https:// (opsional)"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <textarea
                      rows={2}
                      maxLength={800}
                      value={pfSummary}
                      onChange={(e) => setPfSummary(e.target.value)}
                      placeholder="Ringkasan bukti atau catatan perkembangan..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAddOpen(false)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-lg bg-toska-600 px-3.5 py-1.5 font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                      >
                        {saving ? 'Menyimpan...' : 'Simpan Bukti'}
                      </button>
                    </div>
                  </form>
                )}

                {profileData.sPortfolio.length === 0 ? (
                  <EmptyState
                    icon={<FolderKanban className="h-5 w-5" />}
                    title="Belum ada bukti pendukung tambahan"
                    description="Bukti pendukung yang ditambahkan akan tersimpan permanen lintas tahun ajaran dan tidak terhapus saat naik kelas."
                  />
                ) : (
                  <div className="space-y-2">
                    {profileData.sPortfolio.map((item) => {
                      const vMeta = PORTFOLIO_VERIFICATION_META[item.verificationStatus];
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900">{item.title}</span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                {PORTFOLIO_EVIDENCE_LABELS[item.evidenceType]}
                              </span>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${vMeta.className}`}>
                                {vMeta.label}
                              </span>
                            </div>
                            <p className="text-slate-600">{item.summary}</p>
                            <p className="text-[11px] text-slate-500">
                              {item.date} · Sumber: {item.source} · Pembuat: {item.creatorName}
                              {item.indicatorLabel ? ` · ${item.indicatorLabel}` : ''}
                            </p>
                            {item.evidenceUrl && (
                              <a
                                href={item.evidenceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-toska-700 hover:underline font-medium"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Buka tautan bukti
                              </a>
                            )}
                          </div>
                          {editable && item.verificationStatus !== 'terverifikasi' && (
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateVerification({
                                  item,
                                  verificationStatus: 'terverifikasi',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-toska-200 bg-toska-50 px-2.5 py-1 text-[11px] font-semibold text-toska-800 hover:bg-toska-100 shrink-0"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Verifikasi
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
