import React, { useEffect, useMemo, useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { ATTENDANCE_LABELS, ROMAN_GRADE } from '../../utils/constants';
import {
  computeAttendanceSummary,
  validateTeachingJournalForm,
} from '../../utils/assessmentUtils';
import type {
  AttendanceCode,
  ClassRoom,
  LearningObjective,
  LessonModule,
  SemesterType,
  Student,
  TeachingJournal,
  TeachingJournalFormInput,
} from '../../types';

interface TeachingJournalModalProps {
  open: boolean;
  editing: TeachingJournal | null;
  defaultSemester: SemesterType;
  classes: ClassRoom[];
  students: Student[];
  tps: LearningObjective[];
  modules: LessonModule[];
  onClose: () => void;
  onSubmit: (input: TeachingJournalFormInput, classRoom: ClassRoom) => Promise<void>;
}

const ATTENDANCE_OPTIONS: AttendanceCode[] = ['H', 'S', 'I', 'A'];

export function TeachingJournalModal({
  open,
  editing,
  defaultSemester,
  classes,
  students,
  tps,
  modules,
  onClose,
  onSubmit,
}: TeachingJournalModalProps) {
  const [form, setForm] = useState<TeachingJournalFormInput>({
    date: new Date().toISOString().slice(0, 10),
    classId: '',
    semester: defaultSemester,
    jpCount: 4,
    learningObjectiveId: '',
    lessonModuleId: '',
    materialTitle: '',
    method: '',
    activities: '',
    reflection: '',
    followUp: '',
    attendanceRecords: {},
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setForm({
        date: editing.date,
        classId: editing.classId,
        semester: editing.semester,
        jpCount: editing.jpCount,
        learningObjectiveId: editing.learningObjectiveId,
        lessonModuleId: editing.lessonModuleId || '',
        materialTitle: editing.materialTitle,
        method: editing.method,
        activities: editing.activities,
        reflection: editing.reflection,
        followUp: editing.followUp,
        attendanceRecords: { ...(editing.attendanceRecords || {}) },
      });
    } else {
      const initialClassId = classes[0]?.id || '';
      setForm({
        date: new Date().toISOString().slice(0, 10),
        classId: initialClassId,
        semester: defaultSemester,
        jpCount: 4,
        learningObjectiveId: '',
        lessonModuleId: '',
        materialTitle: '',
        method: '',
        activities: '',
        reflection: '',
        followUp: '',
        attendanceRecords: {},
      });
    }
  }, [open, editing, defaultSemester, classes]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === form.classId) || null,
    [classes, form.classId]
  );

  const classStudents = useMemo(() => {
    if (!selectedClass) return [];
    return students
      .filter((s) => s.status === 'active' && s.currentClassId === selectedClass.id)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [students, selectedClass]);

  const filteredTps = useMemo(() => {
    if (!selectedClass) return tps;
    const byGrade = tps.filter((t) => t.grade === selectedClass.grade);
    return byGrade.length > 0 ? byGrade : tps;
  }, [tps, selectedClass]);

  const filteredModules = useMemo(() => {
    if (!selectedClass) return modules;
    return modules.filter(
      (m) =>
        m.grade === selectedClass.grade &&
        (!form.learningObjectiveId || m.learningObjectiveId === form.learningObjectiveId)
    );
  }, [modules, selectedClass, form.learningObjectiveId]);

  const attendanceSummary = useMemo(
    () => computeAttendanceSummary(form.attendanceRecords),
    [form.attendanceRecords]
  );

  function handleClassChange(nextClassId: string) {
    setForm((prev) => ({
      ...prev,
      classId: nextClassId,
      learningObjectiveId: '',
      lessonModuleId: '',
      attendanceRecords: {},
    }));
  }

  function handleModuleSelect(moduleId: string) {
    const mod = modules.find((m) => m.id === moduleId);
    setForm((prev) => ({
      ...prev,
      lessonModuleId: moduleId,
      learningObjectiveId: mod ? mod.learningObjectiveId : prev.learningObjectiveId,
      materialTitle: prev.materialTitle || mod?.title || '',
    }));
  }

  function setStudentAttendance(studentId: string, code: AttendanceCode) {
    setForm((prev) => ({
      ...prev,
      attendanceRecords: {
        ...prev.attendanceRecords,
        [studentId]: code,
      },
    }));
  }

  function markAllPresent() {
    const next: Record<string, AttendanceCode> = {};
    for (const stu of classStudents) {
      next[stu.id] = 'H';
    }
    setForm((prev) => ({ ...prev, attendanceRecords: next }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateTeachingJournalForm(form);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    if (!selectedClass) {
      setErrors({ classId: 'Kelas tidak ditemukan.' });
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSubmit(form, selectedClass);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Gagal menyimpan jurnal mengajar.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={editing ? 'Edit Jurnal Mengajar' : 'Tambah Jurnal Mengajar'}
      description="Catat pelaksanaan pembelajaran PAI, kehadiran siswa per pertemuan, refleksi, dan tindak lanjut."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {errors.form && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]"
          >
            {errors.form}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label htmlFor="jrn-date" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tanggal
            </label>
            <input
              id="jrn-date"
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.date && <p className="mt-1 text-xs text-[#c44536]">{errors.date}</p>}
          </div>

          <div>
            <label htmlFor="jrn-class" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kelas
            </label>
            <select
              id="jrn-class"
              value={form.classId}
              onChange={(e) => handleClassChange(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="">-- Pilih Kelas --</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Fase {c.phase})
                </option>
              ))}
            </select>
            {errors.classId && <p className="mt-1 text-xs text-[#c44536]">{errors.classId}</p>}
          </div>

          <div>
            <label htmlFor="jrn-semester" className="block text-sm font-medium text-slate-700 mb-1.5">
              Semester
            </label>
            <select
              id="jrn-semester"
              value={form.semester}
              onChange={(e) =>
                setForm((f) => ({ ...f, semester: e.target.value as SemesterType }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>
          </div>

          <div>
            <label htmlFor="jrn-jp" className="block text-sm font-medium text-slate-700 mb-1.5">
              Jumlah JP
            </label>
            <input
              id="jrn-jp"
              type="number"
              min={1}
              max={10}
              value={form.jpCount}
              onChange={(e) =>
                setForm((f) => ({ ...f, jpCount: Number(e.target.value) || 0 }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.jpCount && <p className="mt-1 text-xs text-[#c44536]">{errors.jpCount}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="jrn-tp" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tujuan Pembelajaran (TP)
            </label>
            <select
              id="jrn-tp"
              value={form.learningObjectiveId}
              onChange={(e) =>
                setForm((f) => ({ ...f, learningObjectiveId: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="">-- Pilih TP --</option>
              {filteredTps.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {tp.code} (Kls {ROMAN_GRADE[tp.grade] || tp.grade}) — {tp.description.slice(0, 65)}
                </option>
              ))}
            </select>
            {errors.learningObjectiveId && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.learningObjectiveId}</p>
            )}
          </div>

          <div>
            <label htmlFor="jrn-mod" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tautkan Modul Ajar (Opsional)
            </label>
            <select
              id="jrn-mod"
              value={form.lessonModuleId}
              onChange={(e) => handleModuleSelect(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="">-- Tidak Ditautkan --</option>
              {filteredModules.map((mod) => (
                <option key={mod.id} value={mod.id}>
                  {mod.code} — {mod.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="jrn-material" className="block text-sm font-medium text-slate-700 mb-1.5">
              Materi Pokok
            </label>
            <input
              id="jrn-material"
              type="text"
              value={form.materialTitle}
              onChange={(e) => setForm((f) => ({ ...f, materialTitle: e.target.value }))}
              placeholder="Contoh: Teladan Asmaul Husna Al-Malik"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.materialTitle && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.materialTitle}</p>
            )}
          </div>

          <div>
            <label htmlFor="jrn-method" className="block text-sm font-medium text-slate-700 mb-1.5">
              Metode Pembelajaran
            </label>
            <input
              id="jrn-method"
              type="text"
              value={form.method}
              onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
              placeholder="Contoh: Diskusi kelompok, demonstrasi, tanya jawab"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.method && <p className="mt-1 text-xs text-[#c44536]">{errors.method}</p>}
          </div>
        </div>

        <div>
          <label htmlFor="jrn-activities" className="block text-sm font-medium text-slate-700 mb-1.5">
            Ringkasan Aktivitas Pembelajaran
          </label>
          <textarea
            id="jrn-activities"
            rows={3}
            value={form.activities}
            onChange={(e) => setForm((f) => ({ ...f, activities: e.target.value }))}
            placeholder="Uraikan pelaksanaan kegiatan pendahuluan, inti, dan penutup."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.activities && (
            <p className="mt-1 text-xs text-[#c44536]">{errors.activities}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="jrn-reflection" className="block text-sm font-medium text-slate-700 mb-1.5">
              Refleksi Guru
            </label>
            <textarea
              id="jrn-reflection"
              rows={2}
              value={form.reflection}
              onChange={(e) => setForm((f) => ({ ...f, reflection: e.target.value }))}
              placeholder="Kelebihan, kendala, atau respons peserta didik selama pembelajaran."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>
          <div>
            <label htmlFor="jrn-followup" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tindak Lanjut
            </label>
            <textarea
              id="jrn-followup"
              rows={2}
              value={form.followUp}
              onChange={(e) => setForm((f) => ({ ...f, followUp: e.target.value }))}
              placeholder="Rencana pendampingan, remedial, pengayaan, atau penyesuaian pertemuan berikutnya."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>
        </div>

        {/* Attendance Section */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Presensi Peserta Didik
              </h3>
              <p className="text-xs text-slate-500 tabular-nums">
                Hadir: {attendanceSummary.hadir} · Sakit: {attendanceSummary.sakit} · Izin:{' '}
                {attendanceSummary.izin} · Alpha: {attendanceSummary.alpha} (Total tercatat:{' '}
                {attendanceSummary.total})
              </p>
            </div>
            {classStudents.length > 0 && (
              <button
                type="button"
                onClick={markAllPresent}
                className="inline-flex items-center gap-1.5 rounded-lg border border-toska-200 bg-white px-3 py-1.5 text-xs font-semibold text-toska-700 hover:bg-toska-50 transition-colors whitespace-nowrap"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Tandai Semua Hadir
              </button>
            )}
          </div>
          {errors.attendance && (
            <p className="text-xs text-[#c44536]">{errors.attendance}</p>
          )}

          {classStudents.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              Belum ada peserta didik aktif di kelas ini. Anda tetap dapat menyimpan jurnal atau
              menambahkan siswa terlebih dahulu pada menu Peserta Didik.
            </p>
          ) : (
            <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
              {classStudents.map((stu, idx) => {
                const current = form.attendanceRecords[stu.id];
                return (
                  <div
                    key={stu.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">
                        <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                          {idx + 1}.
                        </span>
                        {stu.fullName}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" role="group" aria-label={`Kehadiran ${stu.fullName}`}>
                      {ATTENDANCE_OPTIONS.map((code) => {
                        const selected = current === code;
                        const activeColor =
                          code === 'H'
                            ? 'bg-toska-600 text-white border-toska-600'
                            : code === 'S'
                              ? 'bg-amber-500 text-white border-amber-500'
                              : code === 'I'
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-[#e16152] text-white border-[#e16152]';
                        return (
                          <button
                            key={code}
                            type="button"
                            title={ATTENDANCE_LABELS[code]}
                            onClick={() => setStudentAttendance(stu.id, code)}
                            className={`h-7 w-8 rounded border text-xs font-semibold transition-colors ${
                              selected
                                ? activeColor
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {code}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Jurnal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
