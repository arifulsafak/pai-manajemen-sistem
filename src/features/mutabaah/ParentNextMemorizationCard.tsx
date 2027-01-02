import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  CalendarDays,
  CheckCircle2,
  Clock,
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
import { StatusLabel, SurfaceCard, type StatusTone } from '../../components/ui';
import type {
  FamilyAccount,
  FamilyLink,
  TahfidzPracticeNote,
  TahfidzPracticeStatus,
  TahfidzProgram,
  TahfidzRecord,
  TahfidzStageVerification,
  TahfidzTarget,
  TahfidzTargetStatus,
} from '../../types';

export interface ParentChildTahfidzSnapshot {
  records: TahfidzRecord[];
  targets: TahfidzTarget[];
  programs: TahfidzProgram[];
  stageVerifications: TahfidzStageVerification[];
  practiceNotes: TahfidzPracticeNote[];
}

interface ParentNextMemorizationCardProps {
  schoolId: string;
  academicYearId: string;
  familyAccount: FamilyAccount;
  selectedChild: FamilyLink;
  actorUid: string;
  onOpenTahfidzTab?: () => void;
  /** Optional preloaded snapshot shared by ParentPortalPage to avoid duplicate Firestore queries. */
  sharedData?: ParentChildTahfidzSnapshot | null;
  sharedLoading?: boolean;
  onPracticeNoteUpdated?: (saved: TahfidzPracticeNote) => void;
  hideViewAll?: boolean;
}

const TARGET_STATUS_TONE: Record<TahfidzTargetStatus, StatusTone> = {
  belum_dimulai: 'neutral',
  sedang_dipelajari: 'info',
  siap_disetorkan: 'success',
  menunggu_pemeriksaan: 'warning',
  terverifikasi: 'success',
  perlu_penguatan: 'danger',
};

/**
 * Prominent "HAFALAN BERIKUTNYA" card for the Parent Portal.
 * Strictly bound to the currently selected child (`familyAccountId` + `studentId`).
 * Parents can only read official teacher targets and optionally report home-practice
 * readiness without altering official scores, targets, or verification status.
 */
export function ParentNextMemorizationCard({
  schoolId,
  academicYearId,
  familyAccount,
  selectedChild,
  actorUid,
  onOpenTahfidzTab,
  sharedData,
  sharedLoading,
  onPracticeNoteUpdated,
  hideViewAll = false,
}: ParentNextMemorizationCardProps) {
  const isControlled = sharedData !== undefined;

  const [localLoading, setLocalLoading] = useState(!isControlled);
  const [localTargets, setLocalTargets] = useState<TahfidzTarget[]>([]);
  const [localRecords, setLocalRecords] = useState<TahfidzRecord[]>([]);
  const [localPracticeNotes, setLocalPracticeNotes] = useState<TahfidzPracticeNote[]>([]);
  const [savingStatus, setSavingStatus] = useState<TahfidzPracticeStatus | null>(null);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'danger'>('success');

  useEffect(() => {
    setFeedback('');
  }, [selectedChild.studentId, academicYearId]);

  useEffect(() => {
    if (isControlled) return;
    let active = true;
    setLocalLoading(true);
    setFeedback('');
    void loadParentChildTahfidzData(
      schoolId,
      academicYearId,
      selectedChild.studentId,
      selectedChild.classId,
      familyAccount.id,
      actorUid
    )
      .then((res) => {
        if (!active) return;
        setLocalTargets(res.targets);
        setLocalRecords(res.records);
        setLocalPracticeNotes(res.practiceNotes);
      })
      .catch(() => {
        if (!active) return;
        setLocalTargets([]);
        setLocalRecords([]);
        setLocalPracticeNotes([]);
      })
      .finally(() => {
        if (active) setLocalLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    isControlled,
    schoolId,
    academicYearId,
    selectedChild.studentId,
    selectedChild.classId,
    familyAccount.id,
    actorUid,
  ]);

  const loading = isControlled ? Boolean(sharedLoading) : localLoading;
  const targets = isControlled ? sharedData?.targets || [] : localTargets;
  const records = isControlled ? sharedData?.records || [] : localRecords;
  const practiceNotes = isControlled ? sharedData?.practiceNotes || [] : localPracticeNotes;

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
      if (isControlled && onPracticeNoteUpdated) {
        onPracticeNoteUpdated(saved);
      } else {
        setLocalPracticeNotes((prev) => [
          ...prev.filter((n) => n.targetId !== card.target.id),
          saved,
        ]);
      }
      setFeedbackTone('success');
      setFeedback(
        status === 'siap_disetorkan'
          ? 'Info latihan "Siap Disetorkan" terkirim ke guru (bukan penilaian resmi).'
          : 'Status latihan rumah diperbarui ke "Sedang Dipelajari".'
      );
    } catch {
      setFeedbackTone('danger');
      setFeedback('Gagal menyimpan info latihan. Pastikan perangkat terhubung ke internet.');
    } finally {
      setSavingStatus(null);
    }
  }

  if (loading) {
    return (
      <SurfaceCard variant="cream" padding="md" className="animate-pulse">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-[var(--fig-radius-md)] bg-brand-200/70" />
          <div className="space-y-2 flex-1">
            <div className="h-3.5 w-40 rounded bg-brand-200/70" />
            <div className="h-3 w-56 rounded bg-brand-100" />
          </div>
        </div>
        <div className="mt-3 h-20 rounded-[var(--fig-radius-lg)] bg-surface/80" />
      </SurfaceCard>
    );
  }

  return (
    <SurfaceCard variant="cream" padding="md" className="border-brand-200/90 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--fig-radius-md)] bg-brand-600 text-white shadow-[var(--fig-shadow-xs)]"
          >
            <BookMarked className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              Hafalan Berikutnya
            </p>
            <h2 className="mt-0.5 truncate font-display text-sm sm:text-base font-bold text-ink">
              {selectedChild.studentName}
            </h2>
            <p className="text-xs text-ink-muted">
              Target resmi Guru PAI untuk pendampingan di rumah
            </p>
          </div>
        </div>

        {!hideViewAll && onOpenTahfidzTab && (
          <button
            type="button"
            onClick={onOpenTahfidzTab}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-[var(--fig-radius-md)] border border-brand-200 bg-surface px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-brand-600"
          >
            Lihat Tahfidz
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {resolved.isExceedingClassTarget && (
        <div className="flex items-start gap-2 rounded-[var(--fig-radius-md)] border border-brand-200 bg-brand-100/70 px-3 py-2 text-xs font-medium text-brand-800">
          <Star className="h-4 w-4 shrink-0 mt-0.5 text-brand-700" aria-hidden="true" />
          <span>
            Ananda telah mencapai target kelas dan sedang menjalankan target tambahan.
          </span>
        </div>
      )}

      {!card ? (
        <div className="rounded-[var(--fig-radius-lg)] border border-line bg-surface p-4 text-xs sm:text-sm leading-relaxed text-ink-muted">
          <p className="font-semibold text-ink">Belum ada target hafalan berikutnya</p>
          <p className="mt-1">
            Guru PAI belum menetapkan atau memublikasikan target hafalan berikutnya untuk{' '}
            <strong className="text-ink">{selectedChild.studentName}</strong>. Anda tetap dapat
            mendampingi ananda mengulang (murajaah) surat-surat yang sudah dipelajari di rumah.
          </p>
        </div>
      ) : (
        <div className="rounded-[var(--fig-radius-lg)] border border-line bg-surface p-4 space-y-3.5">
          {/* Surah title & status */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-display text-lg font-bold tracking-tight text-ink leading-snug">
                Q.S. {card.surahLabel}{' '}
                <span className="font-mono text-sm font-semibold text-ink-muted">
                  (Surah ke-{card.target.surahNumber})
                </span>
              </p>
              <p className="mt-0.5 text-sm font-semibold text-brand-700 tabular-nums">
                {card.rangeLabel} · {card.totalVerses} ayat
              </p>
            </div>
            <StatusLabel
              tone={TARGET_STATUS_TONE[card.derivedStatus]}
              icon={
                card.derivedStatus === 'terverifikasi' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )
              }
            >
              {TAHFIDZ_TARGET_STATUS_META[card.derivedStatus].label}
            </StatusLabel>
          </div>

          {/* Quiet metadata row (zero pill soup) */}
          <dl className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-line py-2 text-xs text-ink-muted">
            <div className="inline-flex items-center gap-1">
              <dt className="sr-only">Cakupan</dt>
              <dd className="font-medium text-ink">
                {card.target.scope === 'student' ? 'Target Individual' : 'Target Kelas'}
              </dd>
            </div>
            <span aria-hidden="true" className="text-line-strong">•</span>
            <div>
              <dt className="sr-only">Jenis</dt>
              <dd>{TAHFIDZ_TARGET_KIND_LABELS[card.kind]}</dd>
            </div>
            {(card.target.dueDate || card.target.periodLabel) && (
              <>
                <span aria-hidden="true" className="text-line-strong">•</span>
                <div className="inline-flex items-center gap-1 font-medium text-[var(--fig-status-warning-fg)] tabular-nums">
                  <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <dd>
                    {card.target.dueDate
                      ? `Target setor: ${formatIndonesianDate(card.target.dueDate)}`
                      : card.target.periodLabel}
                  </dd>
                </div>
              </>
            )}
          </dl>

          {/* Unique verified verse progress (SVG bar, zero inline width style) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
              <span>Progres ayat terverifikasi guru</span>
              <span className="font-mono font-bold tabular-nums text-brand-700">
                {card.coveredVerses}/{card.totalVerses} ayat ({card.pct}%)
              </span>
            </div>
            <svg
              viewBox="0 0 100 6"
              preserveAspectRatio="none"
              className="block h-2.5 w-full overflow-hidden rounded-full bg-brand-100"
              role="progressbar"
              aria-valuenow={Math.min(100, Math.max(0, card.pct))}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Progres target ${card.surahLabel}`}
            >
              {card.pct > 0 && (
                <rect
                  x="0"
                  y="0"
                  width={Math.min(100, Math.max(0, card.pct))}
                  height="6"
                  rx="3"
                  fill="#087F5B"
                />
              )}
            </svg>
          </div>

          {/* Teacher guidance & notes */}
          {(card.target.guidance || card.target.notes) && (
            <div className="flex items-start gap-2.5 rounded-[var(--fig-radius-md)] border border-line bg-islamic-cream/70 px-3.5 py-2.5 text-xs leading-relaxed text-ink">
              <HeartHandshake
                className="h-4 w-4 shrink-0 mt-0.5 text-brand-700"
                aria-hidden="true"
              />
              <div className="space-y-1">
                {card.target.guidance && (
                  <p>
                    <strong className="text-brand-800">Arahan latihan di rumah:</strong>{' '}
                    {card.target.guidance}
                  </p>
                )}
                {card.target.notes && (
                  <p>
                    <strong className="text-brand-800">Catatan guru:</strong> {card.target.notes}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Home-practice readiness signal (never modifies official score/target) */}
          {card.derivedStatus !== 'terverifikasi' && (
            <div className="border-t border-line pt-3 space-y-2">
              <p className="text-xs text-ink-muted">
                Info latihan rumah untuk guru (opsional, bukan penilaian resmi):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={savingStatus !== null}
                  onClick={() => void handleUpdatePractice('sedang_dipelajari')}
                  className={`min-h-[44px] rounded-[var(--fig-radius-md)] border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brand-600 ${
                    card.practiceNote?.practiceStatus === 'sedang_dipelajari'
                      ? 'border-blue-300 bg-islamic-blue text-[var(--fig-status-info-fg)]'
                      : 'border-line-strong bg-surface text-ink hover:bg-surface-muted'
                  }`}
                >
                  {savingStatus === 'sedang_dipelajari'
                    ? 'Menyimpan...'
                    : 'Sedang Dipelajari'}
                </button>
                <button
                  type="button"
                  disabled={savingStatus !== null}
                  onClick={() => void handleUpdatePractice('siap_disetorkan')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--fig-radius-md)] border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brand-600 ${
                    card.practiceNote?.practiceStatus === 'siap_disetorkan'
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-brand-200 bg-brand-100/70 text-brand-800 hover:bg-brand-100'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {savingStatus === 'siap_disetorkan'
                      ? 'Mengirim...'
                      : 'Siap Disetorkan'}
                  </span>
                </button>
              </div>
              {feedback && (
                <p
                  role="status"
                  className={`text-xs font-medium ${
                    feedbackTone === 'success'
                      ? 'text-brand-700'
                      : 'text-[var(--fig-status-danger-fg)]'
                  }`}
                >
                  {feedback}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </SurfaceCard>
  );
}
