import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  History,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import {
  MUTABAAH_CODE_META,
  MUTABAAH_LOCATION_LABELS,
  MUTABAAH_SOURCE_LABELS,
} from '../../utils/mutabaahUtils';
import {
  MUTABAAH_CHANGE_ACTION_LABELS,
  MUTABAAH_STATUS_META,
  resolveMutabaahRecordStatus,
  validateMutabaahRecordIntegrity,
} from '../../utils/mutabaahRecapUtils';
import { formatIndonesianDate, toMillis } from '../../utils/syncLogic';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  ClassRoom,
  MutabaahAchievementCode,
  MutabaahChangeLog,
  MutabaahIndicator,
  MutabaahLocation,
  MutabaahObservationSource,
  MutabaahRecord,
  MutabaahRecordFormInput,
  OfflineQueueItem,
  Student,
} from '../../types';

interface MutabaahRecordModalProps {
  open: boolean;
  record: MutabaahRecord | null;
  queuedItem?: OfflineQueueItem;
  isLocalOnly?: boolean;
  academicYearId: string;
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  allRecords: MutabaahRecord[];
  changeLogs: MutabaahChangeLog[];
  canWrite: boolean;
  onClose: () => void;
  onOpenRecord: (rec: MutabaahRecord) => void;
  onSaveCorrection: (params: {
    oldRecord: MutabaahRecord;
    input: MutabaahRecordFormInput;
    student: Student;
    classRoom: ClassRoom;
    indicator: MutabaahIndicator;
    keyChanged: boolean;
    reason: string;
  }) => Promise<void>;
  onSoftDelete: (record: MutabaahRecord, reason: string) => Promise<void>;
  onRestore: (record: MutabaahRecord, reason: string) => Promise<void>;
}

function formatDateTime(value: unknown): string {
  const ms = toMillis(value as never);
  if (!ms) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function MutabaahRecordModal({
  open,
  record,
  queuedItem,
  isLocalOnly = false,
  academicYearId,
  classes,
  students,
  indicators,
  allRecords,
  changeLogs,
  canWrite,
  onClose,
  onOpenRecord,
  onSaveCorrection,
  onSoftDelete,
  onRestore,
}: MutabaahRecordModalProps) {
  const [mode, setMode] = useState<'detail' | 'edit' | 'delete' | 'restore'>('detail');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [indicatorId, setIndicatorId] = useState('');
  const [date, setDate] = useState('');
  const [location, setLocation] = useState<MutabaahLocation>('sekolah');
  const [observationSource, setObservationSource] =
    useState<MutabaahObservationSource>('guru_pai');
  const [achievementCode, setAchievementCode] = useState<MutabaahAchievementCode>('M');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [duplicateTarget, setDuplicateTarget] = useState<MutabaahRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !record) return;
    setMode('detail');
    setSelectedClassId(record.classId);
    setStudentId(record.studentId);
    setIndicatorId(record.indicatorId);
    setDate(record.date);
    setLocation(record.location);
    setObservationSource(record.observationSource);
    setAchievementCode(record.achievementCode);
    setNotes(record.notes || '');
    setReason('');
    setErrors({});
    setDuplicateTarget(null);
  }, [open, record]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  );

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.status === 'active' && s.currentClassId === selectedClassId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students, selectedClassId]
  );

  const phaseIndicators = useMemo(() => {
    if (!activeClass) return [];
    return indicators
      .filter((i) => i.isActive && i.phase === activeClass.phase)
      .sort((a, b) => a.orderIndex - b.orderIndex || a.label.localeCompare(b.label));
  }, [indicators, activeClass]);

  const recordLogs = useMemo(() => {
    if (!record) return [];
    return changeLogs.filter((l) => l.recordId === record.id);
  }, [changeLogs, record]);

  if (!record) return null;

  const status = resolveMutabaahRecordStatus(record, queuedItem);
  const statusMeta = MUTABAAH_STATUS_META[status];
  const codeMeta = MUTABAAH_CODE_META[record.achievementCode];
  const canModify = canWrite && !isLocalOnly;

  async function handleSubmitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!record) return;
    const stu = students.find((s) => s.id === studentId) || null;
    const cls = activeClass;
    const ind = indicators.find((i) => i.id === indicatorId) || null;
    const cleanReason = reason.trim();

    const input: MutabaahRecordFormInput = {
      semester: record.semester,
      classId: selectedClassId,
      studentId,
      date,
      indicatorId,
      location,
      achievementCode,
      observationSource,
      notes,
      changeReason: cleanReason,
    };

    const keyChanged =
      studentId !== record.studentId ||
      indicatorId !== record.indicatorId ||
      date.trim() !== record.date ||
      observationSource !== record.observationSource;

    const check = validateMutabaahRecordIntegrity({
      academicYearId,
      input,
      student: stu,
      classRoom: cls,
      indicator: ind,
      existingRecords: allRecords,
      editingRecordId: keyChanged ? undefined : record.id,
    });

    const nextErrors = { ...check.errors };
    if (cleanReason.length < 3) {
      nextErrors.reason = 'Tuliskan alasan perubahan minimal 3 karakter untuk jejak audit.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setDuplicateTarget(check.duplicateRecord || null);
      return;
    }

    setSubmitting(true);
    setErrors({});
    setDuplicateTarget(null);
    try {
      await onSaveCorrection({
        oldRecord: record,
        input,
        student: stu!,
        classRoom: cls!,
        indicator: ind!,
        keyChanged,
        reason: cleanReason,
      });
      onClose();
    } catch (err) {
      setErrors({ form: getFriendlyFirebaseError(err) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!record) return;
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      setErrors({ reason: 'Tuliskan alasan pembatalan catatan minimal 3 karakter.' });
      return;
    }
    setSubmitting(true);
    setErrors({});
    try {
      await onSoftDelete(record, cleanReason);
      onClose();
    } catch (err) {
      setErrors({ form: getFriendlyFirebaseError(err) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmRestore() {
    if (!record) return;
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      setErrors({ reason: 'Tuliskan alasan pemulihan minimal 3 karakter.' });
      return;
    }
    setSubmitting(true);
    setErrors({});
    try {
      await onRestore(record, cleanReason);
      onClose();
    } catch (err) {
      setErrors({ form: getFriendlyFirebaseError(err) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        mode === 'edit'
          ? 'Koreksi Catatan Mutaba\'ah'
          : mode === 'delete'
            ? 'Batalkan Catatan (Soft Delete)'
            : mode === 'restore'
              ? 'Pulihkan Catatan Mutaba\'ah'
              : 'Detail Catatan Mutaba\'ah'
      }
      description={`${record.studentName} · ${record.className} · ${formatIndonesianDate(record.date)}`}
    >
      <div className="space-y-4">
        {errors.form && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]"
          >
            {errors.form}
          </div>
        )}

        {duplicateTarget && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <p>
                Catatan aktif serupa sudah ada pada{' '}
                <strong>{formatIndonesianDate(duplicateTarget.date)}</strong> untuk{' '}
                <strong>{duplicateTarget.studentName}</strong> ({duplicateTarget.indicatorLabel} ={' '}
                <strong>{MUTABAAH_CODE_META[duplicateTarget.achievementCode].symbol}</strong>).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenRecord(duplicateTarget)}
              className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100"
            >
              Buka Catatan Lama
            </button>
          </div>
        )}

        {mode === 'detail' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${statusMeta.className}`}
              >
                {statusMeta.label}
              </span>
              <span className="font-mono text-xs text-slate-500">
                Revisi #{record.revisionCount || 1}
              </span>
            </div>

            {isLocalOnly && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                Catatan ini masih berada di antrean lokal dan belum tersinkron ke server. Koreksi/pembatalan tersedia setelah sinkronisasi selesai.
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
              <div>
                <dt className="text-slate-500">Indikator</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">{record.indicatorLabel}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Kode Capaian</dt>
                <dd className="mt-0.5 font-bold text-slate-900">
                  {codeMeta.symbol} — {codeMeta.label}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Lokasi Pemantauan</dt>
                <dd className="mt-0.5 font-medium text-slate-800">
                  {MUTABAAH_LOCATION_LABELS[record.location]}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Sumber Pengamatan</dt>
                <dd className="mt-0.5 font-medium text-slate-800">
                  {MUTABAAH_SOURCE_LABELS[record.observationSource]}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Nama Pengisi</dt>
                <dd className="mt-0.5 font-medium text-slate-800">{record.recordedByName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Waktu Pencatatan / Update</dt>
                <dd className="mt-0.5 font-mono text-slate-700">
                  {formatDateTime(record.updatedAt || record.createdAt)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-500">Catatan</dt>
                <dd className="mt-0.5 text-slate-800 whitespace-pre-wrap">
                  {record.notes.trim() || 'Tidak ada catatan tambahan.'}
                </dd>
              </div>
              {record.lastChangeReason && (
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">Alasan Perubahan Terakhir</dt>
                  <dd className="mt-0.5 text-slate-800">{record.lastChangeReason}</dd>
                </div>
              )}
              {record.isDeleted && (
                <div className="sm:col-span-2 rounded-lg border border-slate-300 bg-white p-2.5 text-slate-700">
                  <strong>Dibatalkan oleh {record.deletedByName || 'Pengguna'}</strong>{' '}
                  ({record.deletedAtIso ? formatDateTime(record.deletedAtIso) : '—'})
                  {record.deleteReason ? ` — ${record.deleteReason}` : ''}
                </div>
              )}
            </dl>

            {/* Audit Trail */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <History className="h-3.5 w-3.5 text-toska-600" />
                Riwayat Perubahan ({recordLogs.length})
              </div>
              {recordLogs.length === 0 ? (
                <p className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  Belum ada log perubahan tambahan tercatat untuk dokumen ini.
                </p>
              ) : (
                <ul className="max-h-52 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {recordLogs.map((log) => (
                    <li key={log.id} className="px-3.5 py-2.5 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {MUTABAAH_CHANGE_ACTION_LABELS[log.action]}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                      <p className="text-slate-600">
                        Oleh <strong>{log.actorName}</strong> ({log.actorRole})
                        {log.reason ? ` · Alasan: ${log.reason}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Sebelumnya: {log.previousValue}
                      </p>
                      <p className="text-[11px] text-toska-800">
                        Sesudahnya: {log.newValue}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
              {canModify && !record.isDeleted && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setReason('');
                      setErrors({});
                      setMode('delete');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#c44536] hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Batalkan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReason('');
                      setErrors({});
                      setMode('edit');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit / Koreksi
                  </button>
                </>
              )}
              {canModify && record.isDeleted && (
                <button
                  type="button"
                  onClick={() => {
                    setReason('');
                    setErrors({});
                    setMode('restore');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Pulihkan Catatan
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {mode === 'edit' && (
          <form onSubmit={handleSubmitEdit} noValidate className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="mrec-class" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kelas
                </label>
                <select
                  id="mrec-class"
                  value={selectedClassId}
                  onChange={(e) => {
                    const nextClsId = e.target.value;
                    setSelectedClassId(nextClsId);
                    const firstStu = students.find(
                      (s) => s.status === 'active' && s.currentClassId === nextClsId
                    );
                    if (firstStu) setStudentId(firstStu.id);
                    const nextCls = classes.find((c) => c.id === nextClsId);
                    const firstInd = indicators.find(
                      (i) => i.isActive && i.phase === nextCls?.phase
                    );
                    if (firstInd) setIndicatorId(firstInd.id);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · Fase {c.phase}
                    </option>
                  ))}
                </select>
                {errors.classId && <p className="mt-1 text-xs text-[#c44536]">{errors.classId}</p>}
              </div>

              <div>
                <label htmlFor="mrec-date" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal
                </label>
                <input
                  id="mrec-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none"
                />
                {errors.date && <p className="mt-1 text-xs text-[#c44536]">{errors.date}</p>}
              </div>
            </div>

            <div>
              <label htmlFor="mrec-student" className="block text-xs font-semibold text-slate-700 mb-1">
                Peserta Didik
              </label>
              <select
                id="mrec-student"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              >
                {classStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} {s.nis ? `(${s.nis})` : ''}
                  </option>
                ))}
              </select>
              {errors.studentId && <p className="mt-1 text-xs text-[#c44536]">{errors.studentId}</p>}
            </div>

            <div>
              <label htmlFor="mrec-indicator" className="block text-xs font-semibold text-slate-700 mb-1">
                Indikator Pembiasaan (Fase {activeClass?.phase || '—'})
              </label>
              <select
                id="mrec-indicator"
                value={indicatorId}
                onChange={(e) => setIndicatorId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              >
                {phaseIndicators.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
              </select>
              {errors.indicatorId && (
                <p className="mt-1 text-xs text-[#c44536]">{errors.indicatorId}</p>
              )}
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kode Capaian
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['M', 'B', 'BELUM'] as MutabaahAchievementCode[]).map((code) => {
                  const meta = MUTABAAH_CODE_META[code];
                  const active = achievementCode === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setAchievementCode(code)}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-semibold min-h-[46px] ${
                        active
                          ? code === 'M'
                            ? 'border-toska-600 bg-toska-600 text-white'
                            : code === 'B'
                              ? 'border-amber-500 bg-amber-500 text-white'
                              : 'border-slate-700 bg-slate-700 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {meta.symbol} · {meta.shortLabel}
                    </button>
                  );
                })}
              </div>
              {errors.achievementCode && (
                <p className="mt-1 text-xs text-[#c44536]">{errors.achievementCode}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="mrec-location" className="block text-xs font-semibold text-slate-700 mb-1">
                  Lokasi Pemantauan
                </label>
                <select
                  id="mrec-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value as MutabaahLocation)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                >
                  {Object.entries(MUTABAAH_LOCATION_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="mrec-source" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sumber Pengamatan
                </label>
                <select
                  id="mrec-source"
                  value={observationSource}
                  onChange={(e) =>
                    setObservationSource(e.target.value as MutabaahObservationSource)
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                >
                  {Object.entries(MUTABAAH_SOURCE_LABELS)
                    .filter(([k]) => k !== 'PORTAL_ORANG_TUA' || record.observationSource === 'PORTAL_ORANG_TUA')
                    .map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="mrec-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Tambahan (Opsional)
              </label>
              <textarea
                id="mrec-notes"
                rows={2}
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mrec-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                Alasan Perubahan (Wajib untuk jejak audit)
              </label>
              <input
                id="mrec-reason"
                type="text"
                maxLength={250}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Salah pilih indikator / koreksi tanggal observasi"
                className="w-full rounded-lg border border-amber-200 bg-amber-50/40 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
              />
              {errors.reason && <p className="mt-1 text-xs text-[#c44536]">{errors.reason}</p>}
            </div>

            {(studentId !== record.studentId ||
              indicatorId !== record.indicatorId ||
              date.trim() !== record.date ||
              observationSource !== record.observationSource) && (
              <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                Karena peserta didik/indikator/tanggal/sumber berubah, sistem akan membatalkan (soft delete) catatan lama dan membuat catatan koreksi baru dengan tautan audit utuh.
              </p>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setMode('detail')}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-toska-600 px-5 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Koreksi'}
              </button>
            </div>
          </form>
        )}

        {(mode === 'delete' || mode === 'restore') && (
          <div className="space-y-4">
            <div
              className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
                mode === 'delete'
                  ? 'border-red-200 bg-red-50 text-[#9b2c2c]'
                  : 'border-toska-200 bg-toska-50 text-toska-900'
              }`}
            >
              {mode === 'delete'
                ? 'Catatan tidak akan dihapus permanen. Sistem menerapkan pembatalan lunak (soft delete), mengeluarkan catatan ini dari rekap aktif, serta menyimpan alasan dan riwayat audit.'
                : 'Catatan akan diaktifkan kembali sehingga kembali dihitung pada rekap mingguan dan riwayat aktif.'}
            </div>

            <div>
              <label htmlFor="mrec-action-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                {mode === 'delete' ? 'Alasan Pembatalan' : 'Alasan Pemulihan'}
              </label>
              <input
                id="mrec-action-reason"
                type="text"
                maxLength={250}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  mode === 'delete'
                    ? 'Contoh: Pencatatan ganda / salah input hari libur'
                    : 'Contoh: Pembatalan sebelumnya keliru'
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
              />
              {errors.reason && <p className="mt-1 text-xs text-[#c44536]">{errors.reason}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setMode('detail')}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  void (mode === 'delete' ? handleConfirmDelete() : handleConfirmRestore())
                }
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                  mode === 'delete'
                    ? 'bg-[#c44536] hover:bg-[#a8382a]'
                    : 'bg-toska-600 hover:bg-toska-700'
                }`}
              >
                {submitting
                  ? 'Memproses...'
                  : mode === 'delete'
                    ? 'Konfirmasi Batalkan'
                    : 'Konfirmasi Pulihkan'}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
