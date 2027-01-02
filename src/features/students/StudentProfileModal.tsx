import { useEffect, useState } from 'react';
import { Pencil, History } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { StudentAvatar } from '../../components/StudentAvatar';
import { listEnrollmentsForStudent } from '../../repositories/studentRepository';
import { TableSkeleton } from '../../components/StateViews';
import {
  ENROLLMENT_STATUS_LABELS,
  STUDENT_STATUS_LABELS,
} from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { ClassRoom, Enrollment, Student } from '../../types';

interface StudentProfileModalProps {
  open: boolean;
  schoolId: string;
  student: Student | null;
  classes: ClassRoom[];
  onClose: () => void;
  onEdit: (student: Student) => void;
}

export function StudentProfileModal({
  open,
  schoolId,
  student,
  classes,
  onClose,
  onEdit,
}: StudentProfileModalProps) {
  const [history, setHistory] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !student || !schoolId) {
      setHistory([]);
      return;
    }
    setLoading(true);
    listEnrollmentsForStudent(schoolId, student.id)
      .then(setHistory)
      .catch(() => setHistory([]))
      .finally(() => setLoading(false));
  }, [open, schoolId, student]);

  if (!student) return null;

  const currentClass = classes.find((c) => c.id === student.currentClassId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={student.fullName}
      description={`Profil peserta didik · ${STUDENT_STATUS_LABELS[student.status]}`}
      size="lg"
    >
      <div className="space-y-6">
        <div className="flex items-center gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
          <StudentAvatar
            name={student.fullName}
            photoURL={student.photoURL}
            size="xl"
          />
          <div className="min-w-0">
            <p className="text-base font-bold text-slate-900 truncate">{student.fullName}</p>
            <p className="text-xs text-slate-600">
              {currentClass?.name || `Kelas ${student.currentGrade}`}
              {currentClass ? ` · Fase ${currentClass.phase}` : ''}
              {' · '}
              {STUDENT_STATUS_LABELS[student.status]}
            </p>
            <p className="mt-1 text-xs font-mono tabular-nums text-slate-500">
              NIS: {student.nis || '—'} · NISN: {student.nisn || '—'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-slate-100 pb-5">
          <div>
            <p className="text-xs text-slate-500">NIS / NISN</p>
            <p className="mt-0.5 font-mono tabular-nums text-slate-900 font-medium">
              {student.nis || '—'} / {student.nisn || '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Kelas Saat Ini</p>
            <p className="mt-0.5 text-slate-900 font-medium">
              {currentClass?.name || `Kelas ${student.currentGrade}`}
              {currentClass ? ` · Fase ${currentClass.phase}` : ''}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Jenis Kelamin</p>
            <p className="mt-0.5 text-slate-900">
              {student.gender === 'L' ? 'Laki-laki' : 'Perempuan'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Tempat, Tanggal Lahir</p>
            <p className="mt-0.5 text-slate-900 tabular-nums">
              {student.birthPlace || '—'}, {student.birthDate ? formatIndonesianDate(student.birthDate) : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Nama Orang Tua / Wali</p>
            <p className="mt-0.5 text-slate-900">{student.guardianName || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Catatan</p>
            <p className="mt-0.5 text-slate-700">{student.notes || '—'}</p>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 mb-3">
            <History className="h-4 w-4 text-toska-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Kelas & Kenaikan (Enrollment)
            </h3>
          </div>

          {loading ? (
            <TableSkeleton rows={2} />
          ) : history.length === 0 ? (
            <p className="text-xs text-slate-500 rounded-xl bg-slate-50 px-4 py-3">
              Belum ada catatan riwayat enrollment pada tahun ajaran sebelumnya.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Tahun Ajaran</th>
                    <th className="px-4 py-2.5">Kelas</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Tanggal Catat</th>
                    <th className="px-4 py-2.5">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((enr) => (
                    <tr key={enr.id}>
                      <td className="px-4 py-2.5 font-mono tabular-nums font-medium text-slate-900">
                        {enr.academicYearName}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{enr.className}</td>
                      <td className="px-4 py-2.5 font-semibold text-toska-700">
                        {ENROLLMENT_STATUS_LABELS[enr.status]}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-500">
                        {formatIndonesianDate(enr.enrolledAt)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{enr.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onEdit(student);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Profil
          </button>
        </div>
      </div>
    </Modal>
  );
}
