import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  MessageSquareHeart,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import {
  REFLECTION_PROMPTS_BY_PHASE,
  REFLECTION_SOURCE_LABELS,
  REFLECTION_STATUS_META,
  validateReflectionInput,
} from '../../utils/mutabaahAnalysisUtils';
import {
  formatShortDayMonth,
  getTodayLocalIso,
  getWeekDatesFromAnchor,
} from '../../utils/mutabaahRecapUtils';
import type {
  ClassRoom,
  CurriculumPhase,
  MutabaahReflection,
  MutabaahReflectionSource,
  MutabaahReflectionStatus,
  SemesterType,
  Student,
} from '../../types';

interface MutabaahReflectionsTabProps {
  academicYearId: string;
  semester: SemesterType;
  isHistoricalYear: boolean;
  isAdmin: boolean;
  canWrite: boolean;
  isOnline: boolean;
  classes: ClassRoom[];
  students: Student[];
  reflections: MutabaahReflection[];
  onSaveReflection: (params: {
    classRoom: ClassRoom;
    student: Student;
    weekStart: string;
    weekEnd: string;
    date: string;
    goodHabit: string;
    needsImprovement: string;
    nextWeekStep: string;
    source: MutabaahReflectionSource;
    status: MutabaahReflectionStatus;
    teacherNote: string;
  }) => Promise<void>;
}

export function MutabaahReflectionsTab({
  semester,
  isHistoricalYear,
  isAdmin,
  canWrite,
  isOnline,
  classes,
  students,
  reflections,
  onSaveReflection,
}: MutabaahReflectionsTabProps) {
  const defaultWeek = getWeekDatesFromAnchor(getTodayLocalIso());
  const [phaseFilter, setPhaseFilter] = useState<'all' | CurriculumPhase>('all');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MutabaahReflectionStatus>('all');
  const [searchText, setSearchText] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [formClassId, setFormClassId] = useState(classes[0]?.id || '');
  const [formStudentId, setFormStudentId] = useState('');
  const [formWeekAnchor, setFormWeekAnchor] = useState(defaultWeek[0]);
  const [formGoodHabit, setFormGoodHabit] = useState('');
  const [formNeedsImprovement, setFormNeedsImprovement] = useState('');
  const [formNextWeekStep, setFormNextWeekStep] = useState('');
  const [formSource, setFormSource] = useState<MutabaahReflectionSource>('siswa_pendampingan');
  const [formStatus, setFormStatus] = useState<MutabaahReflectionStatus>('terkirim');
  const [formTeacherNote, setFormTeacherNote] = useState('');

  const editable = canWrite && isOnline && (!isHistoricalYear || isAdmin);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === formClassId) || null,
    [classes, formClassId]
  );

  const studentsInSelectedClass = useMemo(
    () =>
      students
        .filter((s) => s.status === 'active' && s.currentClassId === formClassId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id')),
    [students, formClassId]
  );

  const activePhase: CurriculumPhase = selectedClass?.phase || 'A';
  const prompts = REFLECTION_PROMPTS_BY_PHASE[activePhase];
  const weekDates = useMemo(() => getWeekDatesFromAnchor(formWeekAnchor), [formWeekAnchor]);

  const filteredReflections = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return reflections.filter((r) => {
      if (phaseFilter !== 'all' && r.phase !== phaseFilter) return false;
      if (classFilter !== 'all' && r.classId !== classFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (
        q &&
        !r.studentName.toLowerCase().includes(q) &&
        !r.goodHabit.toLowerCase().includes(q) &&
        !r.nextWeekStep.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reflections, phaseFilter, classFilter, statusFilter, searchText]);

  const counts = useMemo(
    () => ({
      total: reflections.length,
      waiting: reflections.filter((r) => r.status === 'terkirim').length,
      reviewed: reflections.filter((r) => r.status === 'diperiksa').length,
    }),
    [reflections]
  );

  function openNewForm() {
    const cls = classes[0];
    setFormClassId(cls?.id || '');
    const firstStu = cls
      ? students.find((s) => s.status === 'active' && s.currentClassId === cls.id)
      : undefined;
    setFormStudentId(firstStu?.id || '');
    setFormWeekAnchor(getTodayLocalIso());
    setFormGoodHabit('');
    setFormNeedsImprovement('');
    setFormNextWeekStep('');
    setFormSource('siswa_pendampingan');
    setFormStatus('terkirim');
    setFormTeacherNote('');
    setFormError('');
    setFormOpen(true);
  }

  function openEditForm(ref: MutabaahReflection) {
    setFormClassId(ref.classId);
    setFormStudentId(ref.studentId);
    setFormWeekAnchor(ref.weekStart);
    setFormGoodHabit(ref.goodHabit);
    setFormNeedsImprovement(ref.needsImprovement);
    setFormNextWeekStep(ref.nextWeekStep);
    setFormSource(ref.source);
    setFormStatus(ref.status);
    setFormTeacherNote(ref.teacherNote);
    setFormError('');
    setFormOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editable) return;
    setFormError('');

    const stu = students.find((s) => s.id === formStudentId);
    const cls = classes.find((c) => c.id === formClassId);
    const check = validateReflectionInput({
      studentId: formStudentId,
      weekStart: weekDates[0],
      goodHabit: formGoodHabit,
      needsImprovement: formNeedsImprovement,
      nextWeekStep: formNextWeekStep,
      teacherNote: formTeacherNote,
    });
    if (!check.valid || !stu || !cls) {
      setFormError(
        Object.values(check.errors)[0] || 'Lengkapi pilihan kelas dan peserta didik.'
      );
      return;
    }

    setSaving(true);
    try {
      await onSaveReflection({
        classRoom: cls,
        student: stu,
        weekStart: weekDates[0],
        weekEnd: weekDates[6],
        date: getTodayLocalIso(),
        goodHabit: formGoodHabit,
        needsImprovement: formNeedsImprovement,
        nextWeekStep: formNextWeekStep,
        source: formSource,
        status: formStatus,
        teacherNote: formTeacherNote,
      });
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan refleksi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Intro & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Refleksi Mingguan Peserta Didik
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Pertanyaan refleksi disesuaikan dengan perkembangan Fase A, B, dan C untuk membangun kesadaran diri tanpa menghakimi.
          </p>
        </div>
        {editable && (
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700 self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            Catat Refleksi
          </button>
        )}
      </div>

      {isHistoricalYear && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          Tahun ajaran ini bersifat <strong>historis</strong>. Refleksi ditampilkan sebagai arsip perkembangan.
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs text-slate-500">Total Refleksi</p>
          <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{counts.total}</p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
          <p className="text-xs text-blue-700">Menunggu Diperiksa</p>
          <p className="mt-1 text-xl font-bold text-blue-900 tabular-nums">{counts.waiting}</p>
        </div>
        <div className="rounded-xl border border-toska-200 bg-toska-50/60 p-3.5">
          <p className="text-xs text-toska-700">Sudah Diperiksa</p>
          <p className="mt-1 text-xl font-bold text-toska-900 tabular-nums">{counts.reviewed}</p>
        </div>
      </div>

      {/* Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-toska-200 bg-toska-50/40 p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-toska-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Formulir Refleksi · Fase {activePhase} (Semester {semester === 'ganjil' ? 'Ganjil' : 'Genap'})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg p-1 text-slate-500 hover:bg-white"
              aria-label="Tutup formulir refleksi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Kelas</label>
              <select
                value={formClassId}
                onChange={(e) => {
                  const cid = e.target.value;
                  setFormClassId(cid);
                  const first = students.find((s) => s.status === 'active' && s.currentClassId === cid);
                  setFormStudentId(first?.id || '');
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Fase {c.phase})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Peserta Didik</label>
              <select
                value={formStudentId}
                onChange={(e) => setFormStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Pilih peserta didik</option>
                {studentsInSelectedClass.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pekan Refleksi
              </label>
              <input
                type="date"
                value={formWeekAnchor}
                onChange={(e) => setFormWeekAnchor(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {formatShortDayMonth(weekDates[0])} – {formatShortDayMonth(weekDates[6])}
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sumber Catatan</label>
              <select
                value={formSource}
                onChange={(e) => setFormSource(e.target.value as MutabaahReflectionSource)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.entries(REFLECTION_SOURCE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                1. {prompts.goodHabit}
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={formGoodHabit}
                onChange={(e) => setFormGoodHabit(e.target.value)}
                placeholder="Contoh: Aku salat tepat waktu dan membantu ibu di rumah."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                2. {prompts.needsImprovement}
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={formNeedsImprovement}
                onChange={(e) => setFormNeedsImprovement(e.target.value)}
                placeholder="Contoh: Masih suka lupa membaca doa sebelum makan."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                3. {prompts.nextWeekStep}
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={formNextWeekStep}
                onChange={(e) => setFormNextWeekStep(e.target.value)}
                placeholder="Contoh: Mengingat membaca doa sebelum makan bersama keluarga."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tanggapan / Apresiasi Guru (Opsional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={formTeacherNote}
                onChange={(e) => setFormTeacherNote(e.target.value)}
                placeholder="Tulis penguatan positif yang memotivasi peserta didik..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as MutabaahReflectionStatus)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="draft">Draf</option>
                <option value="terkirim">Menunggu Diperiksa</option>
                <option value="diperiksa">Sudah Diperiksa</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Refleksi'}
            </button>
          </div>
        </form>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Cari nama peserta didik atau isi refleksi..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={phaseFilter}
          onChange={(e) => setPhaseFilter(e.target.value as 'all' | CurriculumPhase)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="all">Semua Fase</option>
          <option value="A">Fase A</option>
          <option value="B">Fase B</option>
          <option value="C">Fase C</option>
        </select>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="all">Semua Kelas</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | MutabaahReflectionStatus)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="all">Semua Status</option>
          <option value="draft">Draf</option>
          <option value="terkirim">Menunggu Diperiksa</option>
          <option value="diperiksa">Sudah Diperiksa</option>
        </select>
      </div>

      {/* List */}
      {filteredReflections.length === 0 ? (
        <EmptyState
          icon={<MessageSquareHeart className="h-5 w-5" />}
          title="Belum ada catatan refleksi"
          description="Catat refleksi mingguan peserta didik sesuai Fase A, B, atau C agar menjadi bagian penting dalam analisis SKL dan portofolio."
          actionLabel={editable ? 'Catat Refleksi Pertama' : undefined}
          onAction={editable ? openNewForm : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredReflections.map((ref) => {
            const st = REFLECTION_STATUS_META[ref.status];
            const canEditItem = editable && (ref.status !== 'diperiksa' || isAdmin);
            return (
              <article
                key={ref.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{ref.studentName}</h3>
                    <p className="text-xs text-slate-500">
                      {ref.className} · Fase {ref.phase} · Pekan {formatShortDayMonth(ref.weekStart)}–{formatShortDayMonth(ref.weekEnd)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.className}`}
                  >
                    {st.label}
                  </span>
                </div>

                <div className="space-y-2 text-xs text-slate-700">
                  {ref.goodHabit && (
                    <div className="rounded-lg bg-toska-50/50 p-2.5">
                      <p className="font-semibold text-toska-900">Kebiasaan baik minggu ini</p>
                      <p className="mt-0.5">{ref.goodHabit}</p>
                    </div>
                  )}
                  {ref.needsImprovement && (
                    <div className="rounded-lg bg-amber-50/60 p-2.5">
                      <p className="font-semibold text-amber-900">Perlu diperbaiki / diingat</p>
                      <p className="mt-0.5">{ref.needsImprovement}</p>
                    </div>
                  )}
                  {ref.nextWeekStep && (
                    <div className="rounded-lg bg-blue-50/60 p-2.5">
                      <p className="font-semibold text-blue-900">Langkah nyata minggu depan</p>
                      <p className="mt-0.5">{ref.nextWeekStep}</p>
                    </div>
                  )}
                </div>

                {ref.teacherNote && (
                  <p className="text-xs text-slate-600 border-t border-slate-100 pt-2">
                    <span className="font-semibold text-slate-800">Respon guru:</span> {ref.teacherNote}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    {ref.status === 'diperiksa' && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-toska-600" />
                    )}
                    {REFLECTION_SOURCE_LABELS[ref.source]}
                    {ref.verifiedByName ? ` · Diperiksa ${ref.verifiedByName}` : ''}
                  </span>
                  {canEditItem && (
                    <button
                      type="button"
                      onClick={() => openEditForm(ref)}
                      className="inline-flex items-center gap-1 font-semibold text-toska-700 hover:text-toska-900"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {ref.status === 'terkirim' ? 'Periksa / Edit' : 'Edit'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
