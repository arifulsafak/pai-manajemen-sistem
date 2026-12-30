import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  ClipboardCheck,
  HeartHandshake,
  Save,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { EmptyState } from '../../components/StateViews';
import { getLocalTodayIso } from '../../utils/attendanceUtils';
import {
  HABITUATION_ACTIVITY_PRESETS,
  HABITUATION_STATUS_LABELS,
} from '../../utils/gradeImportUtils';
import {
  deleteDisciplineRecord,
  deleteHabituationRecord,
  saveDisciplineRecord,
  saveHabituationRecord,
} from '../../repositories/gradeImportRepository';
import type {
  AppRoute,
  ClassRoom,
  DisciplineRecord,
  HabituationParticipationStatus,
  HabituationRecord,
  SemesterType,
  Student,
} from '../../types';

interface GradebookManualTabProps {
  schoolId: string;
  academicYearId: string;
  semester: SemesterType;
  classes: ClassRoom[];
  students: Student[];
  disciplineRecords: DisciplineRecord[];
  habituationRecords: HabituationRecord[];
  actorUid: string;
  canEdit: boolean;
  isOnline: boolean;
  onRefresh: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

export function GradebookManualTab({
  schoolId,
  academicYearId,
  semester,
  classes,
  students,
  disciplineRecords,
  habituationRecords,
  actorUid,
  canEdit,
  isOnline,
  onRefresh,
  onNavigate,
}: GradebookManualTabProps) {
  const { showToast } = useToast();
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name)),
    [classes]
  );

  const [mode, setMode] = useState<'discipline' | 'habituation'>('discipline');
  const [classId, setClassId] = useState(sortedClasses[0]?.id || '');
  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.isActive && s.currentClassId === classId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id')),
    [students, classId]
  );
  const [studentId, setStudentId] = useState('');
  const activeStudent =
    classStudents.find((s) => s.id === studentId) || classStudents[0] || null;
  const activeClass = sortedClasses.find((c) => c.id === classId) || null;

  const [date, setDate] = useState(getLocalTodayIso());
  const [saving, setSaving] = useState(false);

  // Discipline fields
  const [hadir, setHadir] = useState(0);
  const [sakit, setSakit] = useState(0);
  const [izin, setIzin] = useState(0);
  const [alpha, setAlpha] = useState(0);
  const [late, setLate] = useState(0);
  const [orderliness, setOrderliness] = useState<string>('');
  const [agreement, setAgreement] = useState<string>('');
  const [disciplineNotes, setDisciplineNotes] = useState('');

  // Habituation fields
  const [activityName, setActivityName] = useState<string>(HABITUATION_ACTIVITY_PRESETS[0]);
  const [participationStatus, setParticipationStatus] =
    useState<HabituationParticipationStatus>('rutin');
  const [frequency, setFrequency] = useState(1);
  const [qualityScore, setQualityScore] = useState<string>('3');
  const [habNotes, setHabNotes] = useState('');

  const scopedDiscipline = useMemo(
    () =>
      disciplineRecords.filter(
        (r) => r.semester === semester && (!classId || r.classId === classId)
      ),
    [disciplineRecords, semester, classId]
  );

  const scopedHabituation = useMemo(
    () =>
      habituationRecords.filter(
        (r) => r.semester === semester && (!classId || r.classId === classId)
      ),
    [habituationRecords, semester, classId]
  );

  async function handleSaveDiscipline(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !isOnline || !activeClass || !activeStudent) return;
    setSaving(true);
    try {
      await saveDisciplineRecord(schoolId, academicYearId, actorUid, {
        semester,
        classRoom: activeClass,
        student: activeStudent,
        date,
        hadirCount: hadir,
        sakitCount: sakit,
        izinCount: izin,
        alphaCount: alpha,
        lateCount: late,
        orderlinessScore: orderliness ? Number(orderliness) : null,
        agreementScore: agreement ? Number(agreement) : null,
        disciplineNotes,
        source: 'manual',
      });
      await onRefresh();
      setDisciplineNotes('');
      showToast({
        type: 'success',
        title: 'Kedisiplinan tersimpan',
        description: `Catatan untuk ${activeStudent.fullName} berhasil disimpan.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan kedisiplinan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveHabituation(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !isOnline || !activeClass || !activeStudent) return;
    if (activityName.trim().length < 2) {
      showToast({ type: 'warning', title: 'Nama kegiatan minimal 2 karakter.' });
      return;
    }
    setSaving(true);
    try {
      await saveHabituationRecord(schoolId, academicYearId, actorUid, {
        semester,
        classRoom: activeClass,
        student: activeStudent,
        activityName,
        date,
        participationStatus,
        frequency,
        qualityScore:
          participationStatus === 'btd' || !qualityScore ? null : Number(qualityScore),
        notes: habNotes,
        source: 'manual',
      });
      await onRefresh();
      setHabNotes('');
      showToast({
        type: 'success',
        title: 'Pembiasaan tersimpan',
        description: `Aktivitas ${activityName} untuk ${activeStudent.fullName} tersimpan.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan pembiasaan',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan server.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDiscipline(id: string) {
    if (!canEdit || !isOnline) return;
    try {
      await deleteDisciplineRecord(schoolId, id);
      await onRefresh();
      showToast({ type: 'success', title: 'Catatan kedisiplinan dihapus.' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    }
  }

  async function handleDeleteHabituation(id: string) {
    if (!canEdit || !isOnline) return;
    try {
      await deleteHabituationRecord(schoolId, id);
      await onRefresh();
      showToast({ type: 'success', title: 'Catatan pembiasaan dihapus.' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menghapus',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    }
  }

  return (
    <div className="space-y-6">
      {/* Shortcut to Existing Modules */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            { route: 'assessments' as AppRoute, label: 'Asesmen & Nilai', desc: 'Sumatif & Remedial', Icon: ClipboardCheck },
            { route: 'attitude' as AppRoute, label: 'Penilaian Sikap', desc: 'KI-1 & KI-2', Icon: HeartHandshake },
            { route: 'attendance' as AppRoute, label: 'Absensi Siswa', desc: 'Harian H/S/I/A', Icon: UserCheck },
            { route: 'tahfidz' as AppRoute, label: 'Tahfidz Digital', desc: 'Setoran & Murajaah', Icon: BookMarked },
          ] as const
        ).map(({ route, label, desc, Icon }) => (
          <button
            key={route}
            type="button"
            onClick={() => onNavigate(route)}
            className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-toska-400 transition-colors"
          >
            <div className="flex items-center justify-between">
              <Icon className="h-4 w-4 text-toska-700" />
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <p className="mt-2 text-xs font-bold text-slate-900">{label}</p>
            <p className="text-[11px] text-slate-500">{desc}</p>
          </button>
        ))}
      </div>

      {/* Mode Switch */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode('discipline')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              mode === 'discipline'
                ? 'bg-toska-600 text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            Input Cepat Kedisiplinan
          </button>
          <button
            type="button"
            onClick={() => setMode('habituation')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              mode === 'habituation'
                ? 'bg-toska-600 text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            Input Cepat Pembiasaan Keagamaan
          </button>
        </div>

        {/* Common Class / Student / Date picker */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="man-class" className="block text-xs font-medium text-slate-700 mb-1">
              Kelas
            </label>
            <select
              id="man-class"
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setStudentId('');
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900"
            >
              {sortedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="man-student" className="block text-xs font-medium text-slate-700 mb-1">
              Peserta Didik
            </label>
            <select
              id="man-student"
              value={activeStudent?.id || ''}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900"
            >
              {classStudents.length === 0 ? (
                <option value="">Tidak ada siswa</option>
              ) : (
                classStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label htmlFor="man-date" className="block text-xs font-medium text-slate-700 mb-1">
              Tanggal
            </label>
            <input
              id="man-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900"
            />
          </div>
        </div>

        {mode === 'discipline' ? (
          <form onSubmit={(e) => void handleSaveDiscipline(e)} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {(
                [
                  ['Hadir', hadir, setHadir],
                  ['Sakit', sakit, setSakit],
                  ['Izin', izin, setIzin],
                  ['Alpha', alpha, setAlpha],
                  ['Terlambat', late, setLate],
                ] as const
              ).map(([label, val, setter]) => (
                <div key={label}>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={366}
                    value={val}
                    onChange={(e) => setter(Math.max(0, Math.min(366, Number(e.target.value) || 0)))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="man-ord" className="block text-xs font-medium text-slate-700 mb-1">
                  Skor Ketertiban (1–4 atau BTD)
                </label>
                <select
                  id="man-ord"
                  value={orderliness}
                  onChange={(e) => setOrderliness(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">BTD (Belum Ada Data)</option>
                  <option value="4">4 — Sangat Baik / Membudaya</option>
                  <option value="3">3 — Baik / Berkembang</option>
                  <option value="2">2 — Mulai Berkembang</option>
                  <option value="1">1 — Perlu Bimbingan</option>
                </select>
              </div>
              <div>
                <label htmlFor="man-agr" className="block text-xs font-medium text-slate-700 mb-1">
                  Kepatuhan Kesepakatan (1–4 atau BTD)
                </label>
                <select
                  id="man-agr"
                  value={agreement}
                  onChange={(e) => setAgreement(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">BTD (Belum Ada Data)</option>
                  <option value="4">4 — Sangat Baik / Membudaya</option>
                  <option value="3">3 — Baik / Berkembang</option>
                  <option value="2">2 — Mulai Berkembang</option>
                  <option value="1">1 — Perlu Bimbingan</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="man-dsc-note" className="block text-xs font-medium text-slate-700 mb-1">
                Catatan Kedisiplinan (Opsional)
              </label>
              <input
                id="man-dsc-note"
                type="text"
                maxLength={400}
                value={disciplineNotes}
                onChange={(e) => setDisciplineNotes(e.target.value)}
                placeholder="Catatan faktual dan pembinaan"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving || !canEdit || !isOnline || !activeStudent}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-toska-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Kedisiplinan'}
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleSaveHabituation(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="man-act" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Kegiatan Pembiasaan
                </label>
                <input
                  id="man-act"
                  type="text"
                  list="habituation-presets"
                  maxLength={120}
                  value={activityName}
                  onChange={(e) => setActivityName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                />
                <datalist id="habituation-presets">
                  {HABITUATION_ACTIVITY_PRESETS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="man-part" className="block text-xs font-medium text-slate-700 mb-1">
                  Status Partisipasi
                </label>
                <select
                  id="man-part"
                  value={participationStatus}
                  onChange={(e) =>
                    setParticipationStatus(e.target.value as HabituationParticipationStatus)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                >
                  {(
                    Object.entries(HABITUATION_STATUS_LABELS) as Array<
                      [HabituationParticipationStatus, string]
                    >
                  ).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="man-freq" className="block text-xs font-medium text-slate-700 mb-1">
                  Frekuensi Pelaksanaan
                </label>
                <input
                  id="man-freq"
                  type="number"
                  min={0}
                  max={366}
                  value={frequency}
                  onChange={(e) => setFrequency(Math.max(0, Math.min(366, Number(e.target.value) || 0)))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="man-qual" className="block text-xs font-medium text-slate-700 mb-1">
                  Skor Kualitas (1–4 atau BTD)
                </label>
                <select
                  id="man-qual"
                  value={participationStatus === 'btd' ? '' : qualityScore}
                  disabled={participationStatus === 'btd'}
                  onChange={(e) => setQualityScore(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100"
                >
                  <option value="">BTD</option>
                  <option value="4">4 — Sangat Baik / Membudaya</option>
                  <option value="3">3 — Baik / Sering</option>
                  <option value="2">2 — Mulai Konsisten</option>
                  <option value="1">1 — Perlu Bimbingan</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="man-hab-note" className="block text-xs font-medium text-slate-700 mb-1">
                Catatan (Opsional)
              </label>
              <input
                id="man-hab-note"
                type="text"
                maxLength={400}
                value={habNotes}
                onChange={(e) => setHabNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving || !canEdit || !isOnline || !activeStudent}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-toska-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pembiasaan'}
            </button>
          </form>
        )}
      </div>

      {/* Saved List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          {mode === 'discipline'
            ? `Catatan Kedisiplinan Tersimpan (${scopedDiscipline.length})`
            : `Catatan Pembiasaan Tersimpan (${scopedHabituation.length})`}
        </h3>
        {mode === 'discipline' ? (
          scopedDiscipline.length === 0 ? (
            <EmptyState
              title="Belum ada catatan kedisiplinan"
              description="Gunakan formulir di atas atau impor berkas Excel untuk menambahkan rekap kedisiplinan."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {scopedDiscipline.slice(0, 30).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {r.studentName} · <span className="text-slate-500 font-normal">{r.date}</span>
                    </p>
                    <p className="text-slate-600 font-mono tabular-nums mt-0.5">
                      H:{r.hadirCount} S:{r.sakitCount} I:{r.izinCount} A:{r.alphaCount} T:{r.lateCount}{' '}
                      · Tertib: {r.orderlinessScore ?? 'BTD'} · Patuh: {r.agreementScore ?? 'BTD'}
                    </p>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteDiscipline(r.id)}
                      aria-label={`Hapus catatan disiplin ${r.studentName}`}
                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )
        ) : scopedHabituation.length === 0 ? (
          <EmptyState
            title="Belum ada catatan pembiasaan"
            description="Catat keaktifan doa pagi, salat Duha, tadarus, atau infak secara manual maupun melalui impor Excel."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {scopedHabituation.slice(0, 30).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">
                    {r.studentName} · <span className="text-slate-500 font-normal">{r.activityName}</span>
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    {HABITUATION_STATUS_LABELS[r.participationStatus]} · Frekuensi {r.frequency}× ·
                    Kualitas: {r.qualityScore ?? 'BTD'} · {r.date}
                  </p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteHabituation(r.id)}
                    aria-label={`Hapus catatan pembiasaan ${r.studentName}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
