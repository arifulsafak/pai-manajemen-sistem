import React from 'react';
import { History } from 'lucide-react';
import { Modal } from '../../components/Modal';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { ScoreHistory } from '../../types';

interface ScoreHistoryModalProps {
  open: boolean;
  title: string;
  history: ScoreHistory[];
  onClose: () => void;
}

const CHANGE_TYPE_LABELS: Record<ScoreHistory['changeType'], string> = {
  input: 'Input Awal',
  koreksi: 'Koreksi',
  remedial: 'Remedial',
  pengayaan: 'Pengayaan',
};

export function ScoreHistoryModal({
  open,
  title,
  history,
  onClose,
}: ScoreHistoryModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Riwayat Perubahan Nilai — ${title}`}
      description="Catatan audit bersifat permanen (append-only) dan tidak dapat diubah atau dihapus."
    >
      {history.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">
          <History className="h-8 w-8 mx-auto text-slate-300 mb-2" />
          Belum ada riwayat perubahan nilai untuk asesmen ini.
        </div>
      ) : (
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
          {history.map((h) => (
            <div key={h.id} className="px-4 py-3 text-sm bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">{h.studentName}</p>
                <span className="text-xs font-medium text-slate-600 tabular-nums">
                  {CHANGE_TYPE_LABELS[h.changeType]} ·{' '}
                  {h.previousScore < 0 ? 'Baru' : h.previousScore} →{' '}
                  <strong className="font-mono text-toska-700">{h.newScore}</strong>
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Alasan: {h.reason || '-'}
              </p>
              <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                Oleh {h.actorName} · {formatIndonesianDate(h.createdAt)}
              </p>
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Tutup
        </button>
      </div>
    </Modal>
  );
}
