import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  CalendarDays,
  CheckCircle2,
  HeartHandshake,
  Star,
} from 'lucide-react';
import {
  loadParentChildTahfidzData,
  saveParentTahfidzPracticeNote,
} from '../../repositories/parentPortalRepository';
import {
  TAHFIDZ_TARGET_KIND_LABELS,
  TAHFIDZ_TARGET_STATUS_META,
  resolveStudentTargets,
} from '../../utils/tahfidzProgramUtils';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  FamilyAccount,
  FamilyLink,
  TahfidzPracticeNote,
  TahfidzPracticeStatus,
  TahfidzRecord,
  TahfidzTarget,
} from '../../types';

interface ParentNextMemorizationCardProps {
  schoolId: string;
  academicYearId: string;
  familyAccount: FamilyAccount;
  selectedChild: FamilyLink;
  actorUid: string;
  onOpenTahfidzTab: () => void;
}

/**
 * Prominent "HAFALAN BERIKUTNYA" hero card shown directly on the Parent Portal home screen.
 * Strictly bound to the currently selected child; parents can report home-practice readiness
 * without altering official teacher targets or scores.
 */
export function ParentNextMemorizationCard({
  schoolId,
  academicYearId,
  familyAccount,
  selectedChild,
  actorUid,
  onOpenTahfidzTab,
}: ParentNextMemorizationCardProps) {
  const [loading, setLoading] = useState(true);
  const [targets, setTargets] = useState<TahfidzTarget[]>([]);
  const [records, setRecords] = useState<TahfidzRecord[]>([]);
  const [practiceNotes, setPracticeNotes] = useState<TahfidzPracticeNote[]>([]);
  const [savingStatus, setSavingStatus] = useState<TahfidzPracticeStatus | null>(null);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFeedback('');
    void loadParentChildTahfidzData(
      schoolId,
      academicYearId,
      selectedChild.studentId,
      selectedChild.classId,
      familyAccount.id
    )
      .then((res) => {
        if (!active) return;
        setTargets(res.targets);
        setRecords(res.records);
        setPracticeNotes(res.practiceNotes);
      })
      .catch(() => {
        if (!active) return;
        setTargets([]);
        setRecords([]);
        setPracticeNotes([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [schoolId, academicYearId, selectedChild.studentId, selectedChild.classId, familyAccount.id]);

  const resolved = useMemo(
    () =>
      resolveStudentTargets({
        studentId: selectedChild.studentId,
        classId: selectedChild.classId,
        allTargets: targets,
        studentRecords: records,
        practiceNotes,
        publishedOnly: true,
      }),
    [selectedChild.studentId, selectedChild.classId, targets, records, practiceNotes]
  );

  const card = resolved.nextMemorizationCard;

  async function handleUpdatePractice(status: TahfidzPracticeStatus) {
    if (!card) return;
    setSavingStatus(status);
    setFeedback('');
    try {
      const saved = await saveParentTahfidzPracticeNote({
        schoolId,
        academicYearId,
        familyAccountId: familyAccount.id,
        studentId: selectedChild.studentId,
        targetId: card.target.id,
        practiceStatus: status,
        note: '',
        actorUid,
        actorName: familyAccount.guardianName || 'Orang Tua',
      });
      setPracticeNotes((prev) => {
        const filtered = prev.filter((n) => n.targetId !== card.target.id);
        return [...filtered, saved];
      });
      setFeedback(
        status === 'siap_disetorkan'
          ? 'Info latihan "Siap Disetorkan" terkirim ke guru (bukan nilai resmi).'
          : 'Status latihan rumah diperbarui ke "Sedang Dipelajari".'
      );
    } catch {
      setFeedback('Gagal menyimpan info latihan. Pastikan perangkat terhubung ke internet.');
    } finally {
      setSavingStatus(null);
    }
  }

  if (loading) {
    return (
      <section className="rounded-2xl border border-toska-200 bg-[#fbf9f3] p-4 animate-pulse">
        <div className="h-4 w-36 rounded bg-toska-200/70" />
        <div className="mt-2 h-6 w-56 rounded bg-toska-100" />
      </section>
    );
  }

  return (
    <section className="rounded-2xl border-2 border-toska-300 bg-[#fbf9f3] p-4 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="rounded-xl bg-toska-700 p-2 text-white shrink-0">
            <BookMarked className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-toska-800">
              Hafalan Berikutnya · {selectedChild.studentName}
            </p>
            <p className="text-[11px] text-slate-600">
              Target resmi Guru PAI untuk dipelajari di rumah
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenTahfidzTab}
          className="inline-flex items-center gap-1 rounded-lg border border-toska-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-toska-800 hover:bg-toska-50"
        >
          Lihat Semua
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      {resolved.isExceedingClassTarget && (
        <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-[11px] font-semibold text-teal-900">
          <Star className="h-3.5 w-3.5 text-teal-700 shrink-0" />
          <span>
            Ananda telah mencapai target kelas dan sedang menjalankan target tambahan.
          </span>
        </div>
      )}

      {!card ? (
        <div className="rounded-xl border border-toska-200/70 bg-white p-3.5 text-xs text-slate-600">
          Belum ada target Hafalan Berikutnya yang dipublikasikan oleh Guru PAI untuk{' '}
          <strong>{selectedChild.studentName}</strong>. Anda tetap dapat mendampingi murajaah surat-surat pendek di rumah.
        </div>
      ) : (
        <div className="rounded-xl border border-toska-200 bg-white p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-base font-bold text-slate-900">
                Q.S. {card.surahLabel} ({card.target.surahNumber})
              </p>
              <p className="text-sm font-semibold text-toska-800">
                {card.rangeLabel} · {card.totalVerses} ayat
              </p>
            </div>
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                TAHFIDZ_TARGET_STATUS_META[card.derivedStatus].badgeClass
              }`}
            >
              {TAHFIDZ_TARGET_STATUS_META[card.derivedStatus].label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
              {card.target.scope === 'student' ? 'Target Individual' : 'Target Kelas'}
            </span>
            <span className="rounded-md bg-toska-50 px-2 py-0.5 font-semibold text-toska-800">
              {TAHFIDZ_TARGET_KIND_LABELS[card.kind]}
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600 uppercase">
              {card.programId === 'custom' ? 'Pengembangan' : card.programId.replace('-', ' ')}
            </span>
            {(card.target.dueDate || card.target.periodLabel) && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-amber-900">
                <CalendarDays className="h-3 w-3" />
                {card.target.dueDate
                  ? `Setor: ${formatIndonesianDate(card.target.dueDate)}`
                  : card.target.periodLabel}
              </span>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-600">
              <span>Progres target (ayat unik lulus)</span>
              <span className="font-bold text-toska-800">
                {card.coveredVerses}/{card.totalVerses} ayat ({card.pct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-toska-100">
              <div
                className="h-full rounded-full bg-toska-600 transition-all"
                style={{ width: `${Math.min(100, card.pct)}%` }}
              />
            </div>
          </div>

          {(card.target.guidance || card.target.notes) && (
            <div className="flex items-start gap-2 rounded-lg border border-toska-100 bg-[#fbf9f3] px-3 py-2 text-xs text-slate-700">
              <HeartHandshake className="h-4 w-4 text-toska-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {card.target.guidance && (
                  <p>
                    <strong>Petunjuk menghafal:</strong> {card.target.guidance}
                  </p>
                )}
                {card.target.notes && (
                  <p>
                    <strong>Catatan guru:</strong> {card.target.notes}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Parent home-practice readiness signal (never alters official teacher score/verification) */}
          {card.derivedStatus !== 'terverifikasi' && (
            <div className="border-t border-slate-100 pt-2.5 space-y-2">
              <p className="text-[11px] text-slate-500">
                Beri tahu guru progres latihan di rumah (info latihan, bukan penilaian resmi):
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={savingStatus !== null}
                  onClick={() => void handleUpdatePractice('sedang_dipelajari')}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    card.practiceNote?.practiceStatus === 'sedang_dipelajari'
                      ? 'border-sky-600 bg-sky-50 text-sky-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Sedang Dipelajari
                </button>
                <button
                  type="button"
                  disabled={savingStatus !== null}
                  onClick={() => void handleUpdatePractice('siap_disetorkan')}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    card.practiceNote?.practiceStatus === 'siap_disetorkan'
                      ? 'border-toska-700 bg-toska-700 text-white'
                      : 'border-toska-300 bg-toska-50 text-toska-800 hover:bg-toska-100'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Siap Disetorkan
                </button>
              </div>
              {feedback && (
                <p className="text-[11px] font-medium text-toska-800">{feedback}</p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
