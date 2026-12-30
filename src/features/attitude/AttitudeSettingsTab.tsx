import { useState } from 'react';
import { Plus, Check, X, Edit3 } from 'lucide-react';
import {
  ATTITUDE_ASPECTS,
  ATTITUDE_ASPECT_MAP,
  ATTITUDE_DEVELOPMENTAL_PRINCIPLES,
  ATTITUDE_RUBRIC_LEVELS,
} from '../../utils/attitudeConstants';
import type { AttitudeAspectCode, AttitudeIndicator } from '../../types';

interface AttitudeSettingsTabProps {
  indicators: AttitudeIndicator[];
  canEdit: boolean;
  onSaveIndicator: (payload: {
    id: string;
    aspectType: AttitudeIndicator['aspectType'];
    aspectCode: AttitudeAspectCode;
    text: string;
    isDefault: boolean;
    isActive: boolean;
    orderIndex: number;
  }) => Promise<boolean>;
}

export function AttitudeSettingsTab({
  indicators,
  canEdit,
  onSaveIndicator,
}: AttitudeSettingsTabProps) {
  const [aspectFilter, setAspectFilter] = useState<'all' | AttitudeAspectCode>('all');
  const [newAspect, setNewAspect] = useState<AttitudeAspectCode>('ketaatan_beribadah');
  const [newText, setNewText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [saving, setSaving] = useState(false);

  const visible = indicators.filter(
    (ind) => aspectFilter === 'all' || ind.aspectCode === aspectFilter
  );

  async function handleAdd() {
    if (!canEdit || newText.trim().length < 5) return;
    const meta = ATTITUDE_ASPECT_MAP[newAspect];
    const nextOrder =
      indicators.reduce((max, i) => Math.max(max, i.orderIndex), 41) + 1;
    const id = `ind-custom-${Date.now()}`;
    setSaving(true);
    try {
      const ok = await onSaveIndicator({
        id,
        aspectType: meta.type,
        aspectCode: newAspect,
        text: newText.trim(),
        isDefault: false,
        isActive: true,
        orderIndex: nextOrder,
      });
      if (ok) setNewText('');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(ind: AttitudeIndicator) {
    if (!canEdit || editingText.trim().length < 5) return;
    setSaving(true);
    try {
      const ok = await onSaveIndicator({
        id: ind.id,
        aspectType: ind.aspectType,
        aspectCode: ind.aspectCode,
        text: editingText.trim(),
        isDefault: ind.isDefault,
        isActive: ind.isActive,
        orderIndex: ind.orderIndex,
      });
      if (ok) setEditingId(null);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(ind: AttitudeIndicator) {
    if (!canEdit) return;
    setSaving(true);
    try {
      await onSaveIndicator({
        id: ind.id,
        aspectType: ind.aspectType,
        aspectCode: ind.aspectCode,
        text: ind.text,
        isDefault: ind.isDefault,
        isActive: !ind.isActive,
        orderIndex: ind.orderIndex,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Rubric & developmental psychology reference */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            Rubrik Skala Penilaian (1–4 &amp; BTD)
          </h2>
          <div className="space-y-2">
            {ATTITUDE_RUBRIC_LEVELS.map((lvl) => (
              <div
                key={lvl.code}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-start gap-3"
              >
                <span className="inline-flex h-8 w-11 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 font-mono text-xs font-bold text-toska-800">
                  {lvl.code}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    {lvl.label}{' '}
                    <span className="font-mono font-normal text-slate-500">
                      ({lvl.rangeLabel})
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">{lvl.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            Prinsip Psikologi Perkembangan Anak SD
          </h2>
          <ul className="space-y-2 text-xs text-slate-700 list-disc pl-4">
            {ATTITUDE_DEVELOPMENTAL_PRINCIPLES.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-500 pt-1">
            Indikator dapat dinonaktifkan tanpa menghapus riwayat observasi yang sudah tercatat.
          </p>
        </section>
      </div>

      {/* Add new indicator */}
      {canEdit && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            Tambah Indikator Perilaku Kustom
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={newAspect}
              onChange={(e) => setNewAspect(e.target.value as AttitudeAspectCode)}
              aria-label="Aspek indikator baru"
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800"
            >
              {ATTITUDE_ASPECTS.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.type === 'spiritual' ? 'KI-1' : 'KI-2'} · {a.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="Tuliskan indikator perilaku yang dapat diamati (min. 5 karakter)..."
              className="sm:col-span-2 h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              disabled={saving || newText.trim().length < 5}
              onClick={() => void handleAdd()}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-toska-600 px-4 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Tambah Indikator
            </button>
          </div>
        </section>
      )}

      {/* Indicators list */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-slate-800">
            Daftar Indikator Observasi ({visible.length})
          </h2>
          <select
            value={aspectFilter}
            onChange={(e) =>
              setAspectFilter(e.target.value as 'all' | AttitudeAspectCode)
            }
            aria-label="Filter aspek indikator"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
          >
            <option value="all">Semua Aspek ({indicators.length})</option>
            {ATTITUDE_ASPECTS.map((a) => (
              <option key={a.code} value={a.code}>
                {a.label}
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-slate-100">
          {visible.map((ind) => {
            const isEditing = editingId === ind.id;
            return (
              <div
                key={ind.id}
                className={`p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  ind.isActive ? '' : 'bg-slate-50/70 opacity-70'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-semibold text-toska-800">
                    {ind.aspectType === 'spiritual' ? 'KI-1' : 'KI-2'} ·{' '}
                    {ATTITUDE_ASPECT_MAP[ind.aspectCode]?.label || ind.aspectCode}
                    {!ind.isDefault && (
                      <span className="ml-2 text-slate-500 font-normal">(Kustom)</span>
                    )}
                    {!ind.isActive && (
                      <span className="ml-2 text-amber-700 font-semibold">(Nonaktif)</span>
                    )}
                  </p>
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="flex-1 h-9 rounded-lg border border-toska-400 bg-white px-2.5 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        disabled={saving || editingText.trim().length < 5}
                        onClick={() => void handleSaveEdit(ind)}
                        aria-label="Simpan indikator"
                        className="rounded-lg bg-toska-600 p-1.5 text-white hover:bg-toska-700 disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Batal edit indikator"
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-800">{ind.text}</p>
                  )}
                </div>

                {canEdit && !isEditing && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(ind.id);
                        setEditingText(ind.text);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3 w-3" />
                      Ubah
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleToggleActive(ind)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {ind.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
