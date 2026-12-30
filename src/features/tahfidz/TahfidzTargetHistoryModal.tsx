import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { EmptyState, LoadingState } from '../../components/StateViews';
import { listTahfidzTargetHistory } from '../../repositories/tahfidzRepository';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { TahfidzTarget, TahfidzTargetHistoryEntry } from '../../types';

const ACTION_LABELS: Record<TahfidzTargetHistoryEntry['action'], string> = {
  create: 'Dibuat',
  update: 'Diubah',
  deactivate: 'Dinonaktifkan',
  reactivate: 'Diaktifkan Kembali',
  publish: 'Dipublikasikan',
  unpublish: 'Dijadikan Draf',
  complete: 'Diselesaikan',
  set_next: 'Ditetapkan Hafalan Berikutnya',
};

interface TahfidzTargetHistoryModalProps {
  open: boolean;
  schoolId: string;
  target: TahfidzTarget | null;
  onClose: () => void;
}

export function TahfidzTargetHistoryModal({
  open,
  schoolId,
  target,
  onClose,
}: TahfidzTargetHistoryModalProps) {
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<TahfidzTargetHistoryEntry[]>([]);

  useEffect(() => {
    if (!open || !target || !schoolId) return;
    setLoading(true);
    void listTahfidzTargetHistory(schoolId, target.id)
      .then((list) => setEntries(list))
      .finally(() => setLoading(false));
  }, [open, schoolId, target]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Riwayat Perubahan Target Hafalan"
      description={
        target
          ? `${target.scope === 'student' ? target.studentName : target.className} · Q.S. ${target.surahName} (${target.startVerse}–${target.endVerse})`
          : undefined
      }
    >
      {loading ? (
        <LoadingState message="Memuat histori perubahan target..." />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5" />}
          title="Belum ada catatan revisi"
          description="Target ini mungkin dibuat sebelum fitur riwayat diaktifkan. Perubahan berikutnya akan otomatis tercatat di sini."
        />
      ) : (
        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-md border border-toska-200 bg-toska-50 px-2 py-0.5 font-semibold text-toska-800">
                  {ACTION_LABELS[entry.action] || entry.action}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {entry.createdAtIso
                    ? `${formatIndonesianDate(entry.createdAtIso.slice(0, 10))} · ${entry.createdAtIso.slice(11, 16)}`
                    : '-'}
                </span>
              </div>
              {entry.previousSummary && entry.previousSummary !== '-' && (
                <p className="text-slate-600">
                  <strong>Sebelumnya:</strong> {entry.previousSummary}
                </p>
              )}
              <p className="text-slate-800">
                <strong>Menjadi:</strong> {entry.nextSummary}
              </p>
              <p className="text-slate-700">
                <strong>Alasan:</strong> {entry.reason}
              </p>
              <p className="text-[11px] text-slate-500">
                Oleh: {entry.actorName || 'Guru PAI'}
              </p>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
