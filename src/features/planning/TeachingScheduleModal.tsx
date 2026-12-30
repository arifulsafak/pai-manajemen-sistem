import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { DAY_OF_WEEK_LABELS } from '../../utils/constants';
import {
  findScheduleConflicts,
  validateTeachingScheduleForm,
} from '../../utils/planningUtils';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  ClassRoom,
  SemesterType,
  TeachingSchedule,
  TeachingScheduleFormInput,
} from '../../types';

interface TeachingScheduleModalProps {
  open: boolean;
  editingItem: TeachingSchedule | null;
  classes: ClassRoom[];
  existingSchedules: TeachingSchedule[];
  defaultSemester: SemesterType;
  onClose: () => void;
  onSubmit: (
    input: TeachingScheduleFormInput,
    classRoom: ClassRoom,
    editingId?: string
  ) => Promise<void>;
}

export function TeachingScheduleModal({
  open,
  editingItem,
  classes,
  existingSchedules,
  defaultSemester,
  onClose,
  onSubmit,
}: TeachingScheduleModalProps) {
  const [form, setForm] = useState<TeachingScheduleFormInput>({
    classId: '',
    semester: defaultSemester,
    dayOfWeek: 1,
    startTime: '07:30',
    endTime: '09:15',
    jpCount: 3,
    room: '',
    notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setForm({
        classId: editingItem.classId,
        semester: editingItem.semester,
        dayOfWeek: editingItem.dayOfWeek,
        startTime: editingItem.startTime,
        endTime: editingItem.endTime,
        jpCount: editingItem.jpCount,
        room: editingItem.room || '',
        notes: editingItem.notes || '',
      });
    } else {
      setForm({
        classId: classes[0]?.id || '',
        semester: defaultSemester,
        dayOfWeek: 1,
        startTime: '07:30',
        endTime: '09:15',
        jpCount: 3,
        room: '',
        notes: '',
      });
    }
    setErrors({});
  }, [open, editingItem, classes, defaultSemester]);

  const liveConflicts = useMemo(
    () => findScheduleConflicts(form, existingSchedules, editingItem?.id),
    [form, existingSchedules, editingItem?.id]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateTeachingScheduleForm(form, existingSchedules, editingItem?.id);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    const cls = classes.find((c) => c.id === form.classId);
    if (!cls) {
      setErrors({ classId: 'Kelas tidak ditemukan.' });
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onSubmit(form, cls, editingItem?.id);
      onClose();
    } catch (err) {
      setErrors({ form: getFriendlyFirebaseError(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingItem ? 'Edit Jadwal Mengajar' : 'Tambah Jadwal Mengajar'}
      description="Sistem otomatis memeriksa bentrok jam mengajar pada hari dan semester yang sama."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
            {errors.form}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sch-class" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kelas (I–VI)
            </label>
            <select
              id="sch-class"
              value={form.classId}
              onChange={(e) => setForm((f) => ({ ...f, classId: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="">-- Pilih Kelas --</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} (Fase {cls.phase})
                </option>
              ))}
            </select>
            {errors.classId && <p className="mt-1 text-xs text-[#c44536]">{errors.classId}</p>}
          </div>

          <div>
            <label htmlFor="sch-semester" className="block text-sm font-medium text-slate-700 mb-1.5">
              Semester
            </label>
            <select
              id="sch-semester"
              value={form.semester}
              onChange={(e) => setForm((f) => ({ ...f, semester: e.target.value as SemesterType }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="ganjil">Ganjil</option>
              <option value="genap">Genap</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="sch-day" className="block text-sm font-medium text-slate-700 mb-1.5">
              Hari
            </label>
            <select
              id="sch-day"
              value={form.dayOfWeek}
              onChange={(e) => setForm((f) => ({ ...f, dayOfWeek: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              {Object.entries(DAY_OF_WEEK_LABELS).map(([num, label]) => (
                <option key={num} value={num}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sch-start" className="block text-sm font-medium text-slate-700 mb-1.5">
              Mulai
            </label>
            <input
              id="sch-start"
              type="time"
              value={form.startTime}
              onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>

          <div>
            <label htmlFor="sch-end" className="block text-sm font-medium text-slate-700 mb-1.5">
              Selesai
            </label>
            <input
              id="sch-end"
              type="time"
              value={form.endTime}
              onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>
        </div>

        {(errors.startTime || errors.endTime) && (
          <p className="text-xs text-[#c44536]">{errors.startTime || errors.endTime}</p>
        )}

        {liveConflicts.length > 0 && !errors.startTime && (
          <div
            className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
            role="alert"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{liveConflicts.map((c) => c.reason).join(' · ')}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sch-jp" className="block text-sm font-medium text-slate-700 mb-1.5">
              Jumlah JP
            </label>
            <input
              id="sch-jp"
              type="number"
              min={1}
              max={10}
              value={form.jpCount}
              onChange={(e) =>
                setForm((f) => ({ ...f, jpCount: Number.parseInt(e.target.value || '0', 10) }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.jpCount && <p className="mt-1 text-xs text-[#c44536]">{errors.jpCount}</p>}
          </div>

          <div>
            <label htmlFor="sch-room" className="block text-sm font-medium text-slate-700 mb-1.5">
              Ruang / Lokasi (Opsional)
            </label>
            <input
              id="sch-room"
              type="text"
              value={form.room}
              onChange={(e) => setForm((f) => ({ ...f, room: e.target.value }))}
              placeholder="Contoh: Ruang Kelas / Mushola"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>
        </div>

        <div>
          <label htmlFor="sch-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
            Catatan (Opsional)
          </label>
          <input
            id="sch-notes"
            type="text"
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            placeholder="Keterangan praktik ibadah, tadarus, dll."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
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
            disabled={saving || liveConflicts.length > 0}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Jadwal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
