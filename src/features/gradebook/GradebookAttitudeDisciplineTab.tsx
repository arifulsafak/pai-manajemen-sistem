import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  HeartHandshake,
  Lock,
  Printer,
  Save,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { EmptyState } from '../../components/StateViews';
import { Modal } from '../../components/Modal';
import {
  ATTITUDE_ASPECTS,
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_CATEGORY_SHORT,
  ATTITUDE_CONTEXT_PRESETS,
  ATTITUDE_OBSERVATION_TYPE_LABELS,
  ATTITUDE_RUBRIC_LEVELS,
} from '../../utils/attitudeConstants';
import {
  detectLabelingTerms,
  formatAttitudeScoreId,
  makeAttitudeLockId,
  mergeAttitudeIndicators,
  validateAttitudeObservationForm,
} from '../../utils/attitudeUtils';
import { getLocalTodayIso } from '../../utils/attendanceUtils';
import {
  buildIntegratedAttitudeDisciplineRecap,
  canMutateAttitudeObservation,
  computeStage3OverviewStats,
  type IntegratedStudentStage3Row,
} from '../../utils/attitudeDisciplineUtils';
import { exportAttitudeDisciplineRecapToExcel } from '../../utils/assessmentExcel';
import {
  createAttitudeObservation,
  deleteAttitudeObservation,
  saveAttitudeDescription,
} from '../../repositories/attitudeRepository';
import {
  deleteDisciplineRecord,
  saveDisciplineRecord,
} from '../../repositories/gradeImportRepository';
import type {
  AppRoute,
  AttendanceSession,
  AttitudeAspectCode,
  AttitudeAssessmentLock,
  AttitudeCategoryKey,
  AttitudeDescription,
  AttitudeIndicator,
  AttitudeObservation,
  AttitudeObservationType,
  AttitudePeriodScope,
  AttitudeScoreValue,
  ClassRoom,
  DisciplineRecord,
  SemesterType,
  Student,
} from '../../types';

type Stage3SubTab = 'recap' | 'observe' | 'discipline' | 'descriptions';

interface GradebookAttitudeDisciplineTabProps {
  schoolId: string;
  academicYearId: string;
  academicYearName: string;
  semester: SemesterType;
  onSemesterChange: (s: SemesterType) => void;
  classes: ClassRoom[];
  students: Student[];
  attitudeIndicators: AttitudeIndicator[];
  attitudeObservations: AttitudeObservation[];
  attitudeLocks: AttitudeAssessmentLock[];
  attitudeDescriptions: AttitudeDescription[];
  attendanceSessions: AttendanceSession[];
  disciplineRecords: DisciplineRecord[];
  actorUid: string;
  actorName: string;
  canEdit: boolean;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

function categoryBadgeClass(cat: AttitudeCategoryKey): string {
  if (cat === 'membudaya') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (cat === 'berkembang') return 'bg-toska-50 text-toska-800 border-toska-200';
  if (cat === 'mulai_berkembang') return 'bg-amber-50 text-amber-800 border-amber-200';
  if (cat === 'perlu_bimbingan') return 'bg-red-50 text-[#c44536] border-red-200';
  return 'bg-slate-100 text-slate-500 border-slate-200';
}

function fmtPctOrBtd(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return 'BTD';
  return `${val.toFixed(1).replace('.', ',')}%`;
}

export function GradebookAttitudeDisciplineTab({
  schoolId,
  academicYearId,
  academicYearName,
  semester,
  onSemesterChange,
  classes,
  students,
  attitudeIndicators,
  attitudeObservations,
  attitudeLocks,
  attitudeDescriptions,
  attendanceSessions,
  disciplineRecords,
  actorUid,
  actorName,
  canEdit,
  isOnline,
  onRefresh,
  onNavigate,
}: GradebookAttitudeDisciplineTabProps) {
  const { showToast } = useToast();

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name)),
    [classes]
  );

  const [selectedClassId, setSelectedClassId] = useState(sortedClasses[0]?.id || '');
  const [period, setPeriod] = useState<AttitudePeriodScope>(semester);
  const [subTab, setSubTab] = useState<Stage3SubTab>('recap');
  const [searchQuery, setSearchQuery] = useState('');

  // Observation form state
  const [obsStudentId, setObsStudentId] = useState('');
  const [obsAspectCode, setObsAspectCode] =
    useState<AttitudeAspectCode>('ketaatan_beribadah');
  const [obsIndicatorId, setObsIndicatorId] = useState('');
  const [obsDate, setObsDate] = useState(getLocalTodayIso());
  const [obsType, setObsType] = useState<AttitudeObservationType>('observasi_langsung');
  const [obsContext, setObsContext] = useState<string>(ATTITUDE_CONTEXT_PRESETS[2]);
  const [obsStatus, setObsStatus] = useState<'scored' | 'btd'>('scored');
  const [obsScore, setObsScore] = useState<AttitudeScoreValue | null>(3);
  const [obsEvidence, setObsEvidence] = useState('');
  const [obsErrors, setObsErrors] = useState<Record<string, string>>({});
  const [savingObs, setSavingObs] = useState(false);

  // Discipline form state (lateness + rubric scores separate from Sakit/Izin)
  const [discStudentId, setDiscStudentId] = useState('');
  const [discDate, setDiscDate] = useState(getLocalTodayIso());
  const [discLate, setDiscLate] = useState(0);
  const [discOrderliness, setDiscOrderliness] = useState<string>('');
  const [discAgreement, setDiscAgreement] = useState<string>('');
  const [discNotes, setDiscNotes] = useState('');
  const [savingDisc, setSavingDisc] = useState(false);

  // Detail & Description editor state
  const [detailRow, setDetailRow] = useState<IntegratedStudentStage3Row | null>(null);
  const [descStudentRow, setDescStudentRow] =
    useState<IntegratedStudentStage3Row | null>(null);
  const [descSpiritual, setDescSpiritual] = useState('');
  const [descSocial, setDescSocial] = useState('');
  const [descCombined, setDescCombined] = useState('');
  const [descApproved, setDescApproved] = useState(false);
  const [savingDesc, setSavingDesc] = useState(false);

  useEffect(() => {
    if (period !== 'tahunan') {
      setPeriod(semester);
    }
  }, [semester]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedClassId && sortedClasses.length > 0) {
      setSelectedClassId(sortedClasses[0].id);
    } else if (
      selectedClassId &&
      sortedClasses.length > 0 &&
      !sortedClasses.some((c) => c.id === selectedClassId)
    ) {
      setSelectedClassId(sortedClasses[0].id);
    }
  }, [selectedClassId, sortedClasses]);

  const activeClass = useMemo(
    () => sortedClasses.find((c) => c.id === selectedClassId) || null,
    [sortedClasses, selectedClassId]
  );

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.isActive && s.currentClassId === selectedClassId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id')),
    [students, selectedClassId]
  );

  useEffect(() => {
    if (classStudents.length > 0) {
      if (!obsStudentId || !classStudents.some((s) => s.id === obsStudentId)) {
        setObsStudentId(classStudents[0].id);
      }
      if (!discStudentId || !classStudents.some((s) => s.id === discStudentId)) {
        setDiscStudentId(classStudents[0].id);
      }
    } else {
      setObsStudentId('');
      setDiscStudentId('');
    }
  }, [classStudents, obsStudentId, discStudentId]);

  const mergedIndicators = useMemo(
    () =>
      mergeAttitudeIndicators(schoolId, academicYearId, attitudeIndicators).filter(
        (ind) => ind.isActive
      ),
    [schoolId, academicYearId, attitudeIndicators]
  );

  const aspectIndicators = useMemo(
    () => mergedIndicators.filter((i) => i.aspectCode === obsAspectCode),
    [mergedIndicators, obsAspectCode]
  );

  useEffect(() => {
    if (
      aspectIndicators.length > 0 &&
      !aspectIndicators.some((i) => i.id === obsIndicatorId)
    ) {
      setObsIndicatorId(aspectIndicators[0].id);
    }
  }, [aspectIndicators, obsIndicatorId]);

  const activeLock = useMemo(() => {
    if (!selectedClassId) return null;
    const lockId = makeAttitudeLockId(academicYearId, semester, selectedClassId);
    return attitudeLocks.find((l) => l.id === lockId) || null;
  }, [attitudeLocks, academicYearId, semester, selectedClassId]);

  const isPeriodLocked = Boolean(activeLock?.isLocked);
  const obsPermission = canMutateAttitudeObservation({ canEdit, isPeriodLocked });

  const integratedRows = useMemo(
    () =>
      buildIntegratedAttitudeDisciplineRecap({
        students,
        attitudeObservations,
        attendanceSessions,
        disciplineRecords,
        period,
        classId: selectedClassId || undefined,
      }),
    [
      students,
      attitudeObservations,
      attendanceSessions,
      disciplineRecords,
      period,
      selectedClassId,
    ]
  );

  const overview = useMemo(
    () => computeStage3OverviewStats(integratedRows),
    [integratedRows]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return integratedRows;
    return integratedRows.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.nis.toLowerCase().includes(q) ||
        r.nisn.toLowerCase().includes(q)
    );
  }, [integratedRows, searchQuery]);

  const scopedObservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return attitudeObservations
      .filter((o) => {
        if (selectedClassId && o.classId !== selectedClassId) return false;
        if (period !== 'tahunan' && o.semester !== period) return false;
        if (
          q &&
          !o.studentName.toLowerCase().includes(q) &&
          !o.factualEvidence.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.observationDate.localeCompare(a.observationDate));
  }, [attitudeObservations, selectedClassId, period, searchQuery]);

  const scopedDisciplineRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return disciplineRecords
      .filter((d) => {
        if (selectedClassId && d.classId !== selectedClassId) return false;
        if (period !== 'tahunan' && d.semester !== period) return false;
        if (q && !d.studentName.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [disciplineRecords, selectedClassId, period, searchQuery]);

  const savedDescByStudent = useMemo(() => {
    const map = new Map<string, AttitudeDescription>();
    for (const d of attitudeDescriptions) {
      if (d.semester === period) {
        map.set(d.studentId, d);
      }
    }
    return map;
  }, [attitudeDescriptions, period]);

  const evidenceLabelWarnings = useMemo(
    () => detectLabelingTerms(obsEvidence),
    [obsEvidence]
  );

  const periodLabel =
    period === 'tahunan'
      ? 'Tahunan (Ganjil + Genap)'
      : period === 'ganjil'
        ? 'Semester Ganjil'
        : 'Semester Genap';

  async function handleSubmitObservation(e: React.FormEvent) {
    e.preventDefault();
    if (!obsPermission.allowed) {
      showToast({
        type: 'error',
        title: 'Tidak dapat menyimpan',
        description: obsPermission.reason || 'Akses ditolak.',
      });
      return;
    }
    if (!isOnline) {
      showToast({
        type: 'error',
        title: 'Sedang Offline',
        description: 'Koneksi internet diperlukan untuk menyimpan catatan observasi sikap.',
      });
      return;
    }
    const stu = classStudents.find((s) => s.id === obsStudentId);
    const ind = aspectIndicators.find((i) => i.id === obsIndicatorId);
    const metaAspect = ATTITUDE_ASPECT_MAP[obsAspectCode];
    if (!activeClass || !stu || !ind) {
      showToast({
        type: 'error',
        title: 'Data belum lengkap',
        description: 'Pilih kelas, siswa, aspek, dan indikator terlebih dahulu.',
      });
      return;
    }

    const input = {
      semester,
      classId: activeClass.id,
      studentId: stu.id,
      aspectType: metaAspect.type,
      aspectCode: obsAspectCode,
      indicatorId: ind.id,
      observationDate: obsDate,
      observationType: obsType,
      context: obsContext,
      factualEvidence: obsEvidence,
      score: obsStatus === 'btd' ? null : obsScore,
      status: obsStatus,
      changeReason: 'Input observasi Gradebook Tahap 3',
    };

    const check = validateAttitudeObservationForm(input);
    if (!check.valid) {
      setObsErrors(check.errors);
      return;
    }

    setSavingObs(true);
    setObsErrors({});
    try {
      await createAttitudeObservation(schoolId, academicYearId, actorUid, input, {
        className: activeClass.name,
        grade: activeClass.grade,
        studentName: stu.fullName,
        indicatorText: ind.text,
        observerName: actorName,
      });
      setObsEvidence('');
      showToast({
        type: 'success',
        title: 'Observasi sikap tersimpan',
        description: `${stu.fullName} · ${metaAspect.label} (${obsStatus === 'btd' ? 'BTD' : `Skor ${obsScore}`}).`,
      });
      await onRefresh();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan observasi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSavingObs(false);
    }
  }

  async function handleDeleteObservation(obs: AttitudeObservation) {
    if (!obsPermission.allowed || !isOnline) {
      showToast({
        type: 'error',
        title: 'Tidak dapat menghapus',
        description: !isOnline
          ? 'Perlu koneksi internet.'
          : obsPermission.reason || 'Akses ditolak.',
      });
      return;
    }
    try {
      await deleteAttitudeObservation(schoolId, obs.id);
      showToast({
        type: 'success',
        title: 'Observasi dihapus',
        description: `Catatan ${obs.studentName} telah dihapus.`,
      });
      await onRefresh();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    }
  }

  async function handleSaveDiscipline(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    if (!isOnline) {
      showToast({
        type: 'error',
        title: 'Sedang Offline',
        description: 'Koneksi internet diperlukan untuk menyimpan catatan kedisiplinan.',
      });
      return;
    }
    const stu = classStudents.find((s) => s.id === discStudentId);
    if (!activeClass || !stu) return;

    const orderVal = discOrderliness ? Number(discOrderliness) : null;
    const agreeVal = discAgreement ? Number(discAgreement) : null;

    setSavingDisc(true);
    try {
      await saveDisciplineRecord(schoolId, academicYearId, actorUid, {
        semester,
        classRoom: activeClass,
        student: stu,
        date: discDate,
        // Keep H/S/I/A zero here so attendanceSessions remains the single source of truth
        // and no double counting happens with excused absences!
        hadirCount: 0,
        sakitCount: 0,
        izinCount: 0,
        alphaCount: 0,
        lateCount: Math.max(0, Math.round(discLate)),
        orderlinessScore: orderVal,
        agreementScore: agreeVal,
        disciplineNotes: discNotes,
        source: 'manual',
      });
      setDiscLate(0);
      setDiscOrderliness('');
      setDiscAgreement('');
      setDiscNotes('');
      showToast({
        type: 'success',
        title: 'Catatan kedisiplinan disimpan',
        description: `${stu.fullName} — keterlambatan dan rubrik berhasil direkam.`,
      });
      await onRefresh();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan kedisiplinan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSavingDisc(false);
    }
  }

  async function handleDeleteDiscipline(record: DisciplineRecord) {
    if (!canEdit || !isOnline) return;
    try {
      await deleteDisciplineRecord(schoolId, record.id);
      showToast({
        type: 'success',
        title: 'Catatan dihapus',
        description: `Data kedisiplinan ${record.studentName} telah dihapus.`,
      });
      await onRefresh();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    }
  }

  function openDescriptionEditor(row: IntegratedStudentStage3Row) {
    const existing = savedDescByStudent.get(row.studentId);
    setDescStudentRow(row);
    setDescSpiritual(existing?.spiritualText || row.descriptionDraft.spiritualText);
    setDescSocial(existing?.socialText || row.descriptionDraft.socialText);
    setDescCombined(existing?.combinedText || row.descriptionDraft.combinedText);
    setDescApproved(Boolean(existing?.isApproved));
  }

  async function handleSaveDescription(e: React.FormEvent) {
    e.preventDefault();
    if (!descStudentRow || !canEdit) return;
    if (!isOnline) {
      showToast({
        type: 'error',
        title: 'Sedang Offline',
        description: 'Koneksi internet diperlukan untuk menyimpan deskripsi perkembangan.',
      });
      return;
    }
    setSavingDesc(true);
    try {
      await saveAttitudeDescription(
        schoolId,
        academicYearId,
        actorUid,
        actorName,
        descStudentRow.studentName,
        {
          semester: period,
          classId: descStudentRow.classId,
          studentId: descStudentRow.studentId,
          spiritualText: descSpiritual,
          socialText: descSocial,
          combinedText:
            descCombined.trim() ||
            `${descSpiritual.trim()} ${descSocial.trim()} ${descStudentRow.descriptionDraft.disciplineText}`.trim(),
          isApproved: descApproved,
        }
      );
      showToast({
        type: 'success',
        title: descApproved ? 'Deskripsi disetujui' : 'Draf deskripsi disimpan',
        description: `Deskripsi perkembangan ${descStudentRow.studentName} tersimpan.`,
      });
      setDescStudentRow(null);
      await onRefresh();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan deskripsi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setSavingDesc(false);
    }
  }

  function handleExportExcel() {
    if (!activeClass) return;
    exportAttitudeDisciplineRecapToExcel({
      rows: integratedRows,
      yearName: academicYearName,
      periodLabel,
      classLabel: activeClass.name,
    });
    showToast({
      type: 'success',
      title: 'Excel diunduh',
      description: `Rekap sikap & kedisiplinan ${activeClass.name} siap dibuka.`,
    });
  }

  if (sortedClasses.length === 0) {
    return (
      <EmptyState
        title="Belum ada master kelas"
        description="Tambahkan kelas I–VI terlebih dahulu di menu Peserta Didik sebelum mengelola penilaian sikap dan kedisiplinan."
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Filter Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Penilaian Sikap &amp; Kedisiplinan (Tahap 3)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Observasi sikap spiritual (KI-1) &amp; sosial (KI-2) berbasis bukti faktual, terpadu
              dengan presensi. <strong>Sakit, Izin Sah, Alpa, dan Keterlambatan</strong> dipisahkan;
              data yang belum tersedia ditandai <strong>BTD</strong> (tidak pernah diberi nilai nol).
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('attitude')}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Modul Sikap
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Modul Absensi
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="st3-class"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Kelas
            </label>
            <select
              id="st3-class"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none"
            >
              {sortedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Fase {c.phase})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="st3-period"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Periode Penilaian
            </label>
            <select
              id="st3-period"
              value={period}
              onChange={(e) => {
                const next = e.target.value as AttitudePeriodScope;
                setPeriod(next);
                if (next === 'ganjil' || next === 'genap') onSemesterChange(next);
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none"
            >
              <option value="ganjil">Semester Ganjil</option>
              <option value="genap">Semester Genap</option>
              <option value="tahunan">Tahunan (Ganjil + Genap)</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="st3-search"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Cari Siswa / Bukti
            </label>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="st3-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama, NIS, atau kata kunci..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2.5 text-sm focus:border-toska-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {isPeriodLocked && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Periode observasi sikap {activeClass?.name} ({semester}) sedang{' '}
              <strong>dikunci</strong>. Buka kunci melalui Modul Sikap apabila perlu menambah atau
              mengubah catatan observasi.
            </span>
          </div>
        )}
      </div>

      {/* Sub-navigation */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 print:hidden">
        {(
          [
            { id: 'recap', label: 'Rekap & Bukti Terpadu', Icon: HeartHandshake },
            {
              id: 'observe',
              label: `Observasi Sikap (${scopedObservations.length})`,
              Icon: ClipboardCheck,
            },
            {
              id: 'discipline',
              label: `Presensi & Disiplin (${scopedDisciplineRecords.length})`,
              Icon: UserCheck,
            },
            { id: 'descriptions', label: 'Deskripsi Perkembangan', Icon: FileText },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* ===================== SUB-TAB 1: REKAP & BUKTI TERPADU ===================== */}
      {subTab === 'recap' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-medium text-slate-500">KI-1 Spiritual</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-toska-700">
                {formatAttitudeScoreId(overview.classSpiritualAverage)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {overview.withSpiritualCount}/{overview.totalStudents} siswa berbukti
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-medium text-slate-500">KI-2 Sosial</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
                {formatAttitudeScoreId(overview.classSocialAverage)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {overview.withSocialCount}/{overview.totalStudents} siswa berbukti
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-medium text-slate-500">Indeks Disiplin</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatAttitudeScoreId(overview.classDisciplineAverage)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {overview.withDisciplineRubricCount} rubrik tercatat
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-medium text-slate-500">Kehadiran Sah (H+S+I)</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-sky-700">
                {fmtPctOrBtd(overview.classExcusedSafeAttendancePct)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Fisik: {fmtPctOrBtd(overview.classPhysicalAttendancePct)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 col-span-2 lg:col-span-1">
              <p className="text-[11px] font-medium text-slate-500">Alpa &amp; Terlambat</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#c44536]">
                {overview.totalAlpa} A · {overview.totalTerlambat} T
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Terpisah: {overview.totalSakit} S · {overview.totalIzinSah} I
              </p>
            </div>
          </div>

          {overview.labelingWarningTotal > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Terdeteksi <strong>{overview.labelingWarningTotal}</strong> catatan observasi yang
                mengandung istilah berpotensi melabeli anak. Disarankan meninjau ulang dan mengganti
                dengan kalimat perilaku faktual di Modul Sikap.
              </span>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Rekap Terpadu Sikap &amp; Kedisiplinan — {activeClass?.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {periodLabel}. Klik baris siswa untuk melihat bukti perilaku faktual dan rincian
                  presensi terpisah.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={integratedRows.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Excel
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak A4
                </button>
              </div>
            </div>

            {filteredRows.length === 0 ? (
              <EmptyState
                title="Tidak ada peserta didik"
                description="Pastikan kelas memiliki peserta didik aktif atau ubah kata kunci pencarian."
              />
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="space-y-2.5 md:hidden">
                  {filteredRows.map((row, idx) => (
                    <button
                      key={row.studentId}
                      type="button"
                      onClick={() => setDetailRow(row)}
                      className="w-full text-left rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 space-y-2 hover:border-toska-300"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm text-slate-900">
                            {idx + 1}. {row.studentName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {row.attitude.totalValidObservations} bukti observasi ·{' '}
                            {row.attitude.totalBtdObservations} BTD
                          </p>
                        </div>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${categoryBadgeClass(row.discipline.overallDisciplineCategory)}`}
                        >
                          {ATTITUDE_CATEGORY_SHORT[row.discipline.overallDisciplineCategory]}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                        <div className="rounded bg-white border border-slate-200 p-2 text-center">
                          <span className="block text-slate-500">KI-1</span>
                          <strong className="font-mono text-toska-700">
                            {formatAttitudeScoreId(row.attitude.spiritualAverage)}
                          </strong>
                        </div>
                        <div className="rounded bg-white border border-slate-200 p-2 text-center">
                          <span className="block text-slate-500">KI-2</span>
                          <strong className="font-mono text-emerald-700">
                            {formatAttitudeScoreId(row.attitude.socialAverage)}
                          </strong>
                        </div>
                        <div className="rounded bg-white border border-slate-200 p-2 text-center">
                          <span className="block text-slate-500">Disiplin</span>
                          <strong className="font-mono text-slate-900">
                            {formatAttitudeScoreId(row.discipline.overallDisciplineScore)}
                          </strong>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums text-slate-600">
                        {row.attendance.hasAttendanceData ? (
                          <>
                            <span className="rounded bg-emerald-50 text-emerald-700 px-1.5 py-0.5">
                              H {row.attendance.hadir}
                            </span>
                            <span className="rounded bg-sky-50 text-sky-700 px-1.5 py-0.5">
                              S {row.attendance.sakit}
                            </span>
                            <span className="rounded bg-indigo-50 text-indigo-700 px-1.5 py-0.5">
                              I {row.attendance.izinSah}
                            </span>
                            <span className="rounded bg-red-50 text-[#c44536] px-1.5 py-0.5">
                              A {row.attendance.alpa}
                            </span>
                          </>
                        ) : (
                          <span className="rounded bg-slate-100 text-slate-500 px-1.5 py-0.5">
                            Presensi: BTD
                          </span>
                        )}
                        <span className="rounded bg-amber-50 text-amber-800 px-1.5 py-0.5">
                          Terlambat: {row.attendance.hasLateData || row.attendance.hasAttendanceData ? row.attendance.terlambat : 'BTD'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[820px] text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5">Siswa</th>
                        <th className="px-2 py-2.5 text-center">KI-1</th>
                        <th className="px-2 py-2.5 text-center">KI-2</th>
                        <th className="px-2 py-2.5 text-center">Bukti</th>
                        <th className="px-2 py-2.5 text-center">H</th>
                        <th className="px-2 py-2.5 text-center">Sakit</th>
                        <th className="px-2 py-2.5 text-center">Izin Sah</th>
                        <th className="px-2 py-2.5 text-center">Alpa</th>
                        <th className="px-2 py-2.5 text-center">Terlambat</th>
                        <th className="px-2 py-2.5 text-center">Disiplin</th>
                        <th className="px-2 py-2.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredRows.map((row, idx) => (
                        <tr
                          key={row.studentId}
                          onClick={() => setDetailRow(row)}
                          className="hover:bg-toska-50/40 cursor-pointer"
                        >
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900">
                              {idx + 1}. {row.studentName}
                            </p>
                            <p className="text-[11px] text-slate-400 tabular-nums">
                              {row.nis || '-'}
                              {row.labelingWarningCount > 0 && (
                                <span className="ml-2 text-amber-700 font-semibold">
                                  ({row.labelingWarningCount} tinjau bahasa)
                                </span>
                              )}
                            </p>
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono font-semibold text-toska-700 tabular-nums">
                            {formatAttitudeScoreId(row.attitude.spiritualAverage)}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatAttitudeScoreId(row.attitude.socialAverage)}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono tabular-nums text-slate-600">
                            {row.attitude.totalValidObservations}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono tabular-nums text-slate-700">
                            {row.attendance.hasAttendanceData ? row.attendance.hadir : 'BTD'}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono tabular-nums text-sky-700">
                            {row.attendance.hasAttendanceData ? row.attendance.sakit : 'BTD'}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono tabular-nums text-indigo-700">
                            {row.attendance.hasAttendanceData ? row.attendance.izinSah : 'BTD'}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono tabular-nums font-semibold text-[#c44536]">
                            {row.attendance.hasAttendanceData ? row.attendance.alpa : 'BTD'}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono tabular-nums text-amber-800">
                            {row.attendance.hasLateData || row.attendance.hasAttendanceData
                              ? row.attendance.terlambat
                              : 'BTD'}
                          </td>
                          <td className="px-2 py-2.5 text-center font-mono font-bold tabular-nums text-slate-900">
                            {formatAttitudeScoreId(row.discipline.overallDisciplineScore)}
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${categoryBadgeClass(row.discipline.overallDisciplineCategory)}`}
                            >
                              {ATTITUDE_CATEGORY_SHORT[row.discipline.overallDisciplineCategory]}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 2: OBSERVASI SIKAP ===================== */}
      {subTab === 'observe' && (
        <div className="space-y-5">
          {obsPermission.allowed ? (
            <form
              onSubmit={handleSubmitObservation}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Catat Observasi Sikap Berbasis Bukti Faktual
                </h3>
                <p className="text-xs text-slate-500">
                  Pilih skor rubrik 1–4 disertai bukti perilaku teramati (minimal 10 karakter), atau
                  pilih <strong>BTD</strong> apabila kesempatan pengamatan belum tersedia.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="obs-stu" className="block text-xs font-medium text-slate-600 mb-1">
                    Peserta Didik
                  </label>
                  <select
                    id="obs-stu"
                    value={obsStudentId}
                    onChange={(e) => setObsStudentId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
                  >
                    {classStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="obs-asp" className="block text-xs font-medium text-slate-600 mb-1">
                    Aspek (KI-1 / KI-2)
                  </label>
                  <select
                    id="obs-asp"
                    value={obsAspectCode}
                    onChange={(e) =>
                      setObsAspectCode(e.target.value as AttitudeAspectCode)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
                  >
                    <optgroup label="KI-1: Sikap Spiritual">
                      {ATTITUDE_ASPECTS.filter((a) => a.type === 'spiritual').map((a) => (
                        <option key={a.code} value={a.code}>
                          {a.label}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="KI-2: Sikap Sosial">
                      {ATTITUDE_ASPECTS.filter((a) => a.type === 'social').map((a) => (
                        <option key={a.code} value={a.code}>
                          {a.label}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <div>
                  <label htmlFor="obs-date" className="block text-xs font-medium text-slate-600 mb-1">
                    Tanggal Pengamatan
                  </label>
                  <input
                    id="obs-date"
                    type="date"
                    value={obsDate}
                    onChange={(e) => setObsDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-toska-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="obs-ind" className="block text-xs font-medium text-slate-600 mb-1">
                    Indikator Perilaku
                  </label>
                  <select
                    id="obs-ind"
                    value={obsIndicatorId}
                    onChange={(e) => setObsIndicatorId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-toska-600 focus:outline-none"
                  >
                    {aspectIndicators.map((ind) => (
                      <option key={ind.id} value={ind.id}>
                        {ind.text}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="obs-type" className="block text-xs font-medium text-slate-600 mb-1">
                    Sumber / Jenis Pengamatan
                  </label>
                  <select
                    id="obs-type"
                    value={obsType}
                    onChange={(e) =>
                      setObsType(e.target.value as AttitudeObservationType)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-toska-600 focus:outline-none"
                  >
                    {Object.entries(ATTITUDE_OBSERVATION_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-600 mb-2">Skor Rubrik</p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {ATTITUDE_RUBRIC_LEVELS.map((lvl) => {
                    const active =
                      lvl.score === null
                        ? obsStatus === 'btd'
                        : obsStatus === 'scored' && obsScore === lvl.score;
                    return (
                      <button
                        key={lvl.code}
                        type="button"
                        onClick={() => {
                          if (lvl.score === null) {
                            setObsStatus('btd');
                            setObsScore(null);
                          } else {
                            setObsStatus('scored');
                            setObsScore(lvl.score);
                          }
                        }}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'border-toska-600 bg-toska-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="block font-mono font-bold text-sm">{lvl.code}</span>
                        <span className="block text-[11px] leading-tight mt-0.5">
                          {lvl.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {obsErrors.score && (
                  <p className="mt-1 text-xs text-[#c44536]">{obsErrors.score}</p>
                )}
              </div>

              <div>
                <label htmlFor="obs-ctx" className="block text-xs font-medium text-slate-600 mb-1">
                  Situasi / Konteks Kegiatan
                </label>
                <input
                  id="obs-ctx"
                  type="text"
                  value={obsContext}
                  onChange={(e) => setObsContext(e.target.value)}
                  placeholder="Contoh: Saat salat berjamaah di musala"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-toska-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="obs-ev" className="block text-xs font-medium text-slate-600 mb-1">
                  Bukti Perilaku Faktual{' '}
                  {obsStatus === 'scored' ? '(wajib min. 10 karakter)' : '(opsional untuk BTD)'}
                </label>
                <textarea
                  id="obs-ev"
                  rows={2}
                  value={obsEvidence}
                  onChange={(e) => setObsEvidence(e.target.value)}
                  placeholder="Contoh: Siswa merapikan mukena setelah salat tanpa diingatkan dan membantu teman mengambil sandal."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-toska-600 focus:bg-white focus:outline-none"
                />
                {obsErrors.factualEvidence && (
                  <p className="mt-1 text-xs text-[#c44536]">{obsErrors.factualEvidence}</p>
                )}
                {evidenceLabelWarnings.length > 0 && (
                  <p className="mt-1 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    Hindari kata pelabelan ({evidenceLabelWarnings.join(', ')}). Uraikan tindakan
                    nyata yang dapat diamati tanpa menghakimi.
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingObs || classStudents.length === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-toska-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {savingObs ? 'Menyimpan...' : 'Simpan Observasi'}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              {obsPermission.reason}
            </div>
          )}

          {/* Observation History Log */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Log Observasi &amp; Bukti Faktual ({scopedObservations.length})
            </h3>
            {scopedObservations.length === 0 ? (
              <EmptyState
                title="Belum ada catatan observasi"
                description="Mulai catat observasi faktual untuk membangun deskripsi sikap yang objektif."
              />
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {scopedObservations.slice(0, 60).map((obs) => {
                  const labels = detectLabelingTerms(obs.factualEvidence);
                  return (
                    <div
                      key={obs.id}
                      className="p-3.5 bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{obs.studentName}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                            {ATTITUDE_ASPECT_MAP[obs.aspectCode]?.label || obs.aspectCode}
                          </span>
                          <span className="text-slate-400 tabular-nums">
                            {obs.observationDate}
                          </span>
                        </div>
                        <p className="text-slate-600">{obs.indicatorText}</p>
                        {obs.factualEvidence && (
                          <p className="text-slate-800 italic">
                            &ldquo;{obs.factualEvidence}&rdquo;
                          </p>
                        )}
                        {labels.length > 0 && (
                          <p className="text-[11px] text-amber-800 font-medium">
                            Tinjau bahasa: terdeteksi kata &ldquo;{labels.join(', ')}&rdquo;.
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`rounded-lg border px-2 py-1 font-mono font-bold ${
                            obs.status === 'btd'
                              ? 'bg-slate-100 border-slate-200 text-slate-500'
                              : 'bg-toska-50 border-toska-200 text-toska-800'
                          }`}
                        >
                          {obs.status === 'btd' ? 'BTD' : `Skor ${obs.score}`}
                        </span>
                        {obsPermission.allowed && (
                          <button
                            type="button"
                            aria-label={`Hapus observasi ${obs.studentName}`}
                            onClick={() => void handleDeleteObservation(obs)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#c44536]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 3: PRESENSI & KEDISIPLINAN ===================== */}
      {subTab === 'discipline' && (
        <div className="space-y-5">
          {canEdit && (
            <form
              onSubmit={handleSaveDiscipline}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Catat Keterlambatan &amp; Rubrik Kedisiplinan
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jumlah <strong>Hadir, Sakit, Izin Sah, dan Alpa</strong> otomatis diambil dari
                  Modul Absensi agar tidak terjadi perhitungan ganda. Gunakan formulir ini khusus
                  untuk <strong>keterlambatan</strong> dan rubrik ketertiban/kesepakatan kelas (atau
                  kosongkan untuk BTD).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="dsc-stu" className="block text-xs font-medium text-slate-600 mb-1">
                    Peserta Didik
                  </label>
                  <select
                    id="dsc-stu"
                    value={discStudentId}
                    onChange={(e) => setDiscStudentId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
                  >
                    {classStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="dsc-date" className="block text-xs font-medium text-slate-600 mb-1">
                    Tanggal
                  </label>
                  <input
                    id="dsc-date"
                    type="date"
                    value={discDate}
                    onChange={(e) => setDiscDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-toska-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dsc-late" className="block text-xs font-medium text-slate-600 mb-1">
                    Keterlambatan (Kali)
                  </label>
                  <input
                    id="dsc-late"
                    type="number"
                    min={0}
                    max={366}
                    value={discLate}
                    onChange={(e) => setDiscLate(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono tabular-nums focus:border-toska-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="dsc-ord" className="block text-xs font-medium text-slate-600 mb-1">
                    Ketertiban (1–4 / BTD)
                  </label>
                  <select
                    id="dsc-ord"
                    value={discOrderliness}
                    onChange={(e) => setDiscOrderliness(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
                  >
                    <option value="">BTD (Belum Ada Data)</option>
                    <option value="4">4 - Membudaya</option>
                    <option value="3">3 - Berkembang Sesuai Harapan</option>
                    <option value="2">2 - Mulai Berkembang</option>
                    <option value="1">1 - Perlu Bimbingan</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="dsc-agr" className="block text-xs font-medium text-slate-600 mb-1">
                    Kesepakatan Kelas (1–4 / BTD)
                  </label>
                  <select
                    id="dsc-agr"
                    value={discAgreement}
                    onChange={(e) => setDiscAgreement(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-toska-600 focus:outline-none"
                  >
                    <option value="">BTD (Belum Ada Data)</option>
                    <option value="4">4 - Membudaya</option>
                    <option value="3">3 - Berkembang Sesuai Harapan</option>
                    <option value="2">2 - Mulai Berkembang</option>
                    <option value="1">1 - Perlu Bimbingan</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="dsc-note" className="block text-xs font-medium text-slate-600 mb-1">
                    Catatan Faktual Kedisiplinan
                  </label>
                  <input
                    id="dsc-note"
                    type="text"
                    value={discNotes}
                    onChange={(e) => setDiscNotes(e.target.value)}
                    placeholder="Contoh: Datang terlambat 10 menit karena hujan; sudah melapor ke guru."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-toska-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingDisc || classStudents.length === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-toska-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {savingDisc ? 'Menyimpan...' : 'Simpan Catatan Disiplin'}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Catatan Keterlambatan &amp; Rubrik ({scopedDisciplineRecords.length})
            </h3>
            {scopedDisciplineRecords.length === 0 ? (
              <EmptyState
                title="Belum ada catatan kedisiplinan tambahan"
                description="Presensi harian tetap terbaca otomatis dari Modul Absensi. Tambahkan keterlambatan atau rubrik ketertiban di atas bila diperlukan."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Siswa</th>
                      <th className="px-2 py-2.5">Tanggal</th>
                      <th className="px-2 py-2.5 text-center">Sumber</th>
                      <th className="px-2 py-2.5 text-center">Terlambat</th>
                      <th className="px-2 py-2.5 text-center">Ketertiban</th>
                      <th className="px-2 py-2.5 text-center">Kesepakatan</th>
                      <th className="px-3 py-2.5">Catatan</th>
                      <th className="px-2 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {scopedDisciplineRecords.map((rec) => (
                      <tr key={rec.id}>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">
                          {rec.studentName}
                        </td>
                        <td className="px-2 py-2.5 tabular-nums text-slate-600">{rec.date}</td>
                        <td className="px-2 py-2.5 text-center text-[11px] text-slate-500">
                          {rec.source}
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono tabular-nums text-amber-800">
                          {rec.lateCount}
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono tabular-nums">
                          {rec.orderlinessScore ?? 'BTD'}
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono tabular-nums">
                          {rec.agreementScore ?? 'BTD'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 max-w-[200px] truncate">
                          {rec.disciplineNotes || '-'}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          {canEdit && (
                            <button
                              type="button"
                              aria-label={`Hapus catatan disiplin ${rec.studentName}`}
                              onClick={() => void handleDeleteDiscipline(rec)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#c44536]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 4: DESKRIPSI PERKEMBANGAN ===================== */}
      {subTab === 'descriptions' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Deskripsi Perkembangan Berbasis Bukti ({periodLabel})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Draf dibuat otomatis murni dari bukti observasi faktual serta rekap presensi terpisah
              (tidak mengarang perilaku pada aspek BTD). Guru dapat meninjau, menyunting, dan
              menyetujui setiap deskripsi.
            </p>
          </div>
          {filteredRows.length === 0 ? (
            <EmptyState
              title="Tidak ada peserta didik"
              description="Pilih kelas yang memiliki peserta didik aktif untuk menyusun deskripsi perkembangan."
            />
          ) : (
            <div className="space-y-3">
              {filteredRows.map((row) => {
                const saved = savedDescByStudent.get(row.studentId);
                return (
                  <div
                    key={row.studentId}
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-sm text-slate-900">{row.studentName}</p>
                        {saved?.isApproved ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            Disetujui
                          </span>
                        ) : saved ? (
                          <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Draf Tersimpan
                          </span>
                        ) : (
                          <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500">
                            Draf Otomatis
                          </span>
                        )}
                      </div>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openDescriptionEditor(row)}
                          className="rounded-lg border border-toska-200 bg-white px-3 py-1.5 text-xs font-semibold text-toska-700 hover:bg-toska-50 self-start sm:self-auto"
                        >
                          Sunting / Setujui
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {saved?.combinedText || row.descriptionDraft.combinedText}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================== STUDENT DETAIL MODAL ===================== */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        size="lg"
        title={detailRow ? `Rincian Sikap & Disiplin — ${detailRow.studentName}` : ''}
        description={
          detailRow
            ? `${periodLabel} · KI-1: ${formatAttitudeScoreId(detailRow.attitude.spiritualAverage)} · KI-2: ${formatAttitudeScoreId(detailRow.attitude.socialAverage)} · Disiplin: ${formatAttitudeScoreId(detailRow.discipline.overallDisciplineScore)}`
            : undefined
        }
      >
        {detailRow && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
              <p className="font-bold text-slate-900">Rincian Presensi &amp; Kedisiplinan</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center tabular-nums">
                <div className="rounded-lg bg-white border border-slate-200 p-2">
                  <span className="block text-[10px] text-slate-500">Hadir</span>
                  <strong className="font-mono text-sm text-emerald-700">
                    {detailRow.attendance.hasAttendanceData ? detailRow.attendance.hadir : 'BTD'}
                  </strong>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2">
                  <span className="block text-[10px] text-slate-500">Sakit</span>
                  <strong className="font-mono text-sm text-sky-700">
                    {detailRow.attendance.hasAttendanceData ? detailRow.attendance.sakit : 'BTD'}
                  </strong>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2">
                  <span className="block text-[10px] text-slate-500">Izin Sah</span>
                  <strong className="font-mono text-sm text-indigo-700">
                    {detailRow.attendance.hasAttendanceData ? detailRow.attendance.izinSah : 'BTD'}
                  </strong>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2">
                  <span className="block text-[10px] text-slate-500">Alpa</span>
                  <strong className="font-mono text-sm text-[#c44536]">
                    {detailRow.attendance.hasAttendanceData ? detailRow.attendance.alpa : 'BTD'}
                  </strong>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2">
                  <span className="block text-[10px] text-slate-500">Terlambat</span>
                  <strong className="font-mono text-sm text-amber-800">
                    {detailRow.attendance.hasLateData || detailRow.attendance.hasAttendanceData
                      ? detailRow.attendance.terlambat
                      : 'BTD'}
                  </strong>
                </div>
              </div>
              <p className="text-[11px] text-slate-600">
                Sumber data:{' '}
                <strong>
                  {detailRow.attendance.source === 'attendance_sessions'
                    ? 'Presensi Harian (Modul Absensi)'
                    : detailRow.attendance.source === 'discipline_records'
                      ? 'Catatan Manual/Impor'
                      : 'Belum tersedia data presensi (BTD)'}
                </strong>
                . Sakit dan izin sah tidak mengurangi skor kedisiplinan.
              </p>
            </div>

            <div>
              <p className="font-bold text-slate-900 mb-2">Bukti Perilaku Faktual Terbaru</p>
              {detailRow.recentEvidenceExcerpts.length === 0 ? (
                <p className="text-slate-500">
                  Belum ada bukti observasi faktual (BTD) pada periode ini.
                </p>
              ) : (
                <div className="space-y-2">
                  {detailRow.recentEvidenceExcerpts.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-lg border border-slate-200 bg-white p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-semibold text-slate-800">
                          {ev.aspectLabel} · {ev.date}
                        </span>
                        <span className="font-mono font-bold text-toska-700">
                          Skor {ev.score}
                        </span>
                      </div>
                      <p className="text-slate-600 italic">&ldquo;{ev.evidence}&rdquo;</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-toska-200 bg-toska-50/50 p-3.5 space-y-1">
              <p className="font-bold text-toska-900">Ringkasan Narasi Berbasis Bukti</p>
              <p className="text-slate-700 leading-relaxed">
                {detailRow.descriptionDraft.combinedText}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailRow;
                    setDetailRow(null);
                    openDescriptionEditor(target);
                  }}
                  className="rounded-lg bg-toska-600 px-4 py-2 font-semibold text-white hover:bg-toska-700"
                >
                  Sunting Deskripsi
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ===================== DESCRIPTION EDITOR MODAL ===================== */}
      <Modal
        open={Boolean(descStudentRow)}
        onClose={() => {
          if (!savingDesc) setDescStudentRow(null);
        }}
        size="lg"
        title={descStudentRow ? `Sunting Deskripsi — ${descStudentRow.studentName}` : ''}
        description={`Periode ${periodLabel}. Teks tersimpan di koleksi attitudeDescriptions.`}
      >
        {descStudentRow && (
          <form onSubmit={handleSaveDescription} className="space-y-4 text-xs">
            <div>
              <label htmlFor="desc-sp" className="block font-semibold text-slate-700 mb-1">
                Deskripsi Sikap Spiritual (KI-1)
              </label>
              <textarea
                id="desc-sp"
                rows={3}
                value={descSpiritual}
                onChange={(e) => setDescSpiritual(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-toska-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="desc-so" className="block font-semibold text-slate-700 mb-1">
                Deskripsi Sikap Sosial (KI-2)
              </label>
              <textarea
                id="desc-so"
                rows={3}
                value={descSocial}
                onChange={(e) => setDescSocial(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-toska-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="desc-cb" className="block font-semibold text-slate-700 mb-1">
                Deskripsi Gabungan (Sikap + Presensi &amp; Kedisiplinan)
              </label>
              <textarea
                id="desc-cb"
                rows={4}
                value={descCombined}
                onChange={(e) => setDescCombined(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-toska-600 focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={descApproved}
                onChange={(e) => setDescApproved(e.target.checked)}
                className="rounded border-slate-300 text-toska-600 focus:ring-toska-600"
              />
              Tandai sebagai deskripsi final yang telah disetujui guru
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={savingDesc}
                onClick={() => setDescStudentRow(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingDesc}
                className="rounded-lg bg-toska-600 px-5 py-2 font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
              >
                {savingDesc ? 'Menyimpan...' : 'Simpan Deskripsi'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
