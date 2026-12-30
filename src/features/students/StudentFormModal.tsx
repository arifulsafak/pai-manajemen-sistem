import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { STUDENT_FIELD_LIMITS, STUDENT_STATUS_LABELS } from '../../utils/constants';
import { validateStudentForm } from '../../utils/studentUtils';
import type {
  ClassRoom,
  Student,
  StudentFormInput,
  StudentGender,
  StudentStatus,
} from '../../types';

interface StudentFormModalProps {
  open: boolean;
  editingStudent: Student | null;
  classes: ClassRoom[];
  existingStudents: Student[];
  onClose: () => void;
  onSubmit: (input: StudentFormInput, targetClass: ClassRoom) => Promise<void>;
}

const DEFAULT_FORM: StudentFormInput = {
  fullName: '',
  nis: '',
  nisn: '',
  gender: 'L',
  birthPlace: '',
  birthDate: '',
  currentClassId: '',
  status: 'active',
  guardianName: '',
  notes: '',
};

export function StudentFormModal({
  open,
  editingStudent,
  classes,
  existingStudents,
  onClose,
  onSubmit,
}: StudentFormModalProps) {
  const [form, setForm] = useState<StudentFormInput>(DEFAULT_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editingStudent) {
      setForm({
        fullName: editingStudent.fullName,
        nis: editingStudent.nis,
        nisn: editingStudent.nisn,
        gender: editingStudent.gender,
        birthPlace: editingStudent.birthPlace,
        birthDate: editingStudent.birthDate,
        currentClassId: editingStudent.currentClassId,
        status: editingStudent.status,
        guardianName: editingStudent.guardianName || '',
        notes: editingStudent.notes || '',
      });
    } else {
      setForm({
        ...DEFAULT_FORM,
        currentClassId: classes[0]?.id || '',
      });
    }
  }, [open, editingStudent, classes]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validation = validateStudentForm(form, existingStudents, editingStudent?.id);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    const targetClass = classes.find((c) => c.id === form.currentClassId);
    if (!targetClass) {
      setErrors({ currentClassId: 'Kelas yang dipilih tidak ditemukan.' });
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      await onSubmit(form, targetClass);
      onClose();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Gagal menyimpan data peserta didik.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingStudent ? 'Edit Peserta Didik' : 'Tambah Peserta Didik'}
      description="Validasi NISN 10 digit dan deteksi duplikasi NIS/NISN dijalankan otomatis."
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errors.form && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
            {errors.form}
          </div>
        )}

        <div>
          <label htmlFor="stu-name" className="block text-sm font-medium text-slate-700 mb-1.5">
            Nama Lengkap
          </label>
          <input
            id="stu-name"
            type="text"
            maxLength={STUDENT_FIELD_LIMITS.fullNameMax}
            value={form.fullName}
            onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
            placeholder="Sesuai akta kelahiran / rapor"
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
          {errors.fullName && <p className="mt-1 text-xs text-[#c44536]">{errors.fullName}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="stu-nis" className="block text-sm font-medium text-slate-700 mb-1.5">
              NIS (Nomor Induk Sekolah)
            </label>
            <input
              id="stu-nis"
              type="text"
              maxLength={STUDENT_FIELD_LIMITS.nisMax}
              value={form.nis}
              onChange={(e) => setForm((f) => ({ ...f, nis: e.target.value }))}
              placeholder="Contoh: 2401001"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.nis && <p className="mt-1 text-xs text-[#c44536]">{errors.nis}</p>}
          </div>

          <div>
            <label htmlFor="stu-nisn" className="block text-sm font-medium text-slate-700 mb-1.5">
              NISN (10 Digit, Opsional)
            </label>
            <input
              id="stu-nisn"
              type="text"
              inputMode="numeric"
              maxLength={STUDENT_FIELD_LIMITS.nisn}
              value={form.nisn}
              onChange={(e) =>
                setForm((f) => ({ ...f, nisn: e.target.value.replace(/[^0-9]/g, '') }))
              }
              placeholder="0123456789"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.nisn && <p className="mt-1 text-xs text-[#c44536]">{errors.nisn}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="stu-gender" className="block text-sm font-medium text-slate-700 mb-1.5">
              Jenis Kelamin
            </label>
            <select
              id="stu-gender"
              value={form.gender}
              onChange={(e) =>
                setForm((f) => ({ ...f, gender: e.target.value as StudentGender }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          </div>

          <div>
            <label htmlFor="stu-class" className="block text-sm font-medium text-slate-700 mb-1.5">
              Kelas Saat Ini
            </label>
            <select
              id="stu-class"
              value={form.currentClassId}
              onChange={(e) => setForm((f) => ({ ...f, currentClassId: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Fase {c.phase})
                </option>
              ))}
            </select>
            {errors.currentClassId && (
              <p className="mt-1 text-xs text-[#c44536]">{errors.currentClassId}</p>
            )}
          </div>

          <div>
            <label htmlFor="stu-status" className="block text-sm font-medium text-slate-700 mb-1.5">
              Status
            </label>
            <select
              id="stu-status"
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({ ...f, status: e.target.value as StudentStatus }))
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            >
              {Object.entries(STUDENT_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="stu-bplace" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tempat Lahir
            </label>
            <input
              id="stu-bplace"
              type="text"
              maxLength={STUDENT_FIELD_LIMITS.birthPlaceMax}
              value={form.birthPlace}
              onChange={(e) => setForm((f) => ({ ...f, birthPlace: e.target.value }))}
              placeholder="Contoh: Banyuwangi"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>

          <div>
            <label htmlFor="stu-bdate" className="block text-sm font-medium text-slate-700 mb-1.5">
              Tanggal Lahir
            </label>
            <input
              id="stu-bdate"
              type="date"
              value={form.birthDate}
              onChange={(e) => setForm((f) => ({ ...f, birthDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
            {errors.birthDate && <p className="mt-1 text-xs text-[#c44536]">{errors.birthDate}</p>}
          </div>
        </div>

        <div>
          <label htmlFor="stu-guardian" className="block text-sm font-medium text-slate-700 mb-1.5">
            Nama Orang Tua / Wali (Opsional)
          </label>
          <input
            id="stu-guardian"
            type="text"
            maxLength={STUDENT_FIELD_LIMITS.guardianNameMax}
            value={form.guardianName}
            onChange={(e) => setForm((f) => ({ ...f, guardianName: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
          />
        </div>

        <div>
          <label htmlFor="stu-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
            Catatan Tambahan (Opsional)
          </label>
          <textarea
            id="stu-notes"
            rows={2}
            maxLength={STUDENT_FIELD_LIMITS.notesMax}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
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
            disabled={submitting}
            className="rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
          >
            {submitting
              ? 'Menyimpan...'
              : editingStudent
              ? 'Simpan Perubahan'
              : 'Tambah Siswa'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
