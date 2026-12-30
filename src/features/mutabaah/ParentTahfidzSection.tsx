import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookMarked,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Info,
  Lock,
  MessageSquareText,
  RefreshCw,
  Repeat,
  Star,
  Target,
} from 'lucide-react';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import {
  loadParentChildTahfidzData,
  saveParentTahfidzPracticeNote,
} from '../../repositories/parentPortalRepository';
import {
  PARENT_TAHFIDZ_STATUS_META,
  buildParentTahfidzSummary,
  filterParentTahfidzRecords,
  type ParentTahfidzAnnotatedRecord,
  type ParentTahfidzDisplayStatus,
} from '../../utils/parentTahfidzUtils';
import {
  TAHFIDZ_STAGE_STATUS_META,
  TAHFIDZ_TARGET_KIND_LABELS,
  TAHFIDZ_TARGET_STATUS_META,
  computeStudentProgramStages,
  getDefaultTahfidzPrograms,
  resolveStudentTargets,
} from '../../utils/tahfidzProgramUtils';
import { TAHFIDZ_PREDICATE_LABELS } from '../../utils/constants';
import { formatIndonesianDate } from '../../utils/syncLogic';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import type {
  FamilyAccount,
  FamilyLink,
  TahfidzPracticeNote,
  TahfidzPracticeStatus,
  TahfidzProgram,
  TahfidzRecord,
  TahfidzStageVerification,
  TahfidzTarget,
} from '../../types';

interface ParentTahfidzSectionProps {
  schoolId: string;
  academicYearId: string;
  academicYearName: string;
  selectedChild: FamilyLink;
  familyAccount: FamilyAccount;
  actorUid: string;
}

type TahfidzSubTab = 'ringkasan' | 'setoran' | 'murajaah' | 'catatan';

export function ParentTahfidzSection({
  schoolId,
  academicYearId,
  academicYearName,
  selectedChild,
  familyAccount,
  actorUid,
}: ParentTahfidzSectionProps) {
  const [subTab, setSubTab] = useState<TahfidzSubTab>('ringkasan');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [records, setRecords] = useState<TahfidzRecord[]>([]);
  const [targets, setTargets] = useState<TahfidzTarget[]>([]);
  const [programs, setPrograms] = useState<TahfidzProgram[]>(() => getDefaultTahfidzPrograms(schoolId));
  const [stageVerifications, setStageVerifications] = useState<TahfidzStageVerification[]>([]);
  const [practiceNotes, setPracticeNotes] = useState<TahfidzPracticeNote[]>([]);
  const [savingPracticeId, setSavingPracticeId] = useState<string | null>(null);
  const [practiceFeedback, setPracticeFeedback] = useState('');

  // Filters for Riwayat Setoran & Murajaah
  const [surahFilter, setSurahFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ParentTahfidzDisplayStatus | 'all'>('all');
  const [dateFilter, setDateFilter] = useState('');

  async function fetchData() {
    setLoading(true);
    setError('');
    try {
      const res = await loadParentChildTahfidzData(
        schoolId,
        academicYearId,
        selectedChild.studentId,
        selectedChild.classId,
        familyAccount.id
      );
      setRecords(res.records);
      setTargets(res.targets);
      setPrograms(res.programs);
      setStageVerifications(res.stageVerifications);
      setPracticeNotes(res.practiceNotes);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchData();
    setSurahFilter('all');
    setStatusFilter('all');
    setDateFilter('');
    setPracticeFeedback('');
  }, [schoolId, academicYearId, selectedChild.studentId, selectedChild.classId, familyAccount.id]);

  async function handleSavePractice(targetId: string, status: TahfidzPracticeStatus) {
    setSavingPracticeId(targetId);
    setPracticeFeedback('');
    try {
      const saved = await saveParentTahfidzPracticeNote({
        schoolId,
        academicYearId,
        familyAccountId: familyAccount.id,
        studentId: selectedChild.studentId,
        targetId,
        practiceStatus: status,
        note: '',
        actorUid,
        actorName: familyAccount.guardianName || 'Orang Tua',
      });
      setPracticeNotes((prev) => [...prev.filter((n) => n.targetId !== targetId), saved]);
      setPracticeFeedback(
        status === 'siap_disetorkan'
          ? 'Status latihan rumah "Siap Disetorkan" terkirim ke guru (bukan penilaian resmi).'
          : 'Status latihan rumah diperbarui ke "Sedang Dipelajari".'
      );
    } catch (err) {
      setPracticeFeedback(getFriendlyFirebaseError(err));
    } finally {
      setSavingPracticeId(null);
    }
  }

  const summary = useMemo(
    () =>
      buildParentTahfidzSummary({
        studentId: selectedChild.studentId,
        classId: selectedChild.classId,
        records,
        targets,
      }),
    [selectedChild.studentId, selectedChild.classId, records, targets]
  );

  const resolvedTargets = useMemo(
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

  const programStages = useMemo(
    () =>
      computeStudentProgramStages({
        programs,
        studentRecords: records,
        verifications: stageVerifications,
      }),
    [programs, records, stageVerifications]
  );

  const filteredSetoran = useMemo(
    () =>
      filterParentTahfidzRecords(summary.newSetoranRecords, {
        surahNumber: surahFilter,
        status: statusFilter,
        dateQuery: dateFilter,
      }),
    [summary.newSetoranRecords, surahFilter, statusFilter, dateFilter]
  );

  const filteredMurajaah = useMemo(
    () =>
      filterParentTahfidzRecords(summary.murajaahRecords, {
        surahNumber: surahFilter,
        status: statusFilter,
        dateQuery: dateFilter,
      }),
    [summary.murajaahRecords, surahFilter, statusFilter, dateFilter]
  );

  const recordsWithNotes = useMemo(
    () => summary.annotatedRecords.filter((item) => item.record.notes.trim().length > 0),
    [summary.annotatedRecords]
  );

  if (loading) {
    return <LoadingState message={`Memuat perkembangan Tahfidz ${selectedChild.studentName}...`} />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void fetchData()} />;
  }

  return (
    <div className="space-y-4">
      {/* Warm header banner */}
      <section className="rounded-2xl border border-toska-200 bg-[#fbf9f3] p-4 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="rounded-xl bg-toska-600 p-2 text-white shrink-0">
              <BookMarked className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Tahfidz &amp; Hafalan Al-Qur&apos;an · {selectedChild.studentName}
              </h2>
              <p className="text-xs text-slate-600">
                {selectedChild.className} · Tahun Ajaran {academicYearName} (akses baca saja)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchData()}
            aria-label="Muat ulang data Tahfidz"
            className="rounded-lg border border-toska-200 bg-white p-1.5 text-toska-700 hover:bg-toska-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Conceptual link with Mutaba'ah */}
        <div className="flex items-start gap-2 rounded-xl border border-toska-200/70 bg-white/80 px-3 py-2 text-[11px] leading-relaxed text-slate-700">
          <Info className="h-3.5 w-3.5 text-toska-700 shrink-0 mt-0.5" />
          <p>
            <strong>Mutaba&apos;ah</strong> mencatat pembiasaan membaca Al-Qur&apos;an di rumah, sedangkan{' '}
            <strong>Tahfidz</strong> mencatat capaian hafalan &amp; kualitas setoran yang diuji guru. Keduanya dipisahkan agar aktivitas tidak dihitung ganda.
          </p>
        </div>
      </section>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'ringkasan', label: 'Ringkasan & Target' },
            { id: 'setoran', label: `Riwayat Setoran (${summary.newSetoranRecords.length})` },
            { id: 'murajaah', label: `Murajaah (${summary.murajaahRecords.length})` },
            { id: 'catatan', label: 'Catatan & Sertifikat' },
          ] as Array<{ id: TahfidzSubTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              subTab === t.id
                ? 'border-toska-700 bg-toska-700 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* RINGKASAN & TARGET */}
      {subTab === 'ringkasan' && (
        <div className="space-y-4">
          {/* Exceeding class target badge */}
          {resolvedTargets.isExceedingClassTarget && (
            <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-semibold text-teal-900">
              <Star className="h-4 w-4 text-teal-700 shrink-0" />
              <span>
                Ananda telah melampaui target kelas dan sedang menjalankan target tambahan.
              </span>
            </div>
          )}

          {/* HAFALAN BERIKUTNYA card inside Tahfidz tab */}
          {resolvedTargets.nextMemorizationCard && (
            <section className="rounded-2xl border-2 border-toska-300 bg-[#fbf9f3] p-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-toska-800">
                    Hafalan Berikutnya
                  </p>
                  <p className="text-base font-bold text-slate-900">
                    Q.S. {resolvedTargets.nextMemorizationCard.surahLabel} (
                    {resolvedTargets.nextMemorizationCard.target.surahNumber}) ·{' '}
                    {resolvedTargets.nextMemorizationCard.rangeLabel}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {resolvedTargets.nextMemorizationCard.target.scope === 'student'
                      ? 'Target Individual'
                      : 'Target Kelas'}{' '}
                    · {TAHFIDZ_TARGET_KIND_LABELS[resolvedTargets.nextMemorizationCard.kind]} ·{' '}
                    {resolvedTargets.nextMemorizationCard.totalVerses} ayat
                    {resolvedTargets.nextMemorizationCard.target.dueDate
                      ? ` · Setor ${formatIndonesianDate(resolvedTargets.nextMemorizationCard.target.dueDate)}`
                      : ''}
                  </p>
                </div>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                    TAHFIDZ_TARGET_STATUS_META[resolvedTargets.nextMemorizationCard.derivedStatus]
                      .badgeClass
                  }`}
                >
                  {
                    TAHFIDZ_TARGET_STATUS_META[resolvedTargets.nextMemorizationCard.derivedStatus]
                      .label
                  }
                </span>
              </div>
              {resolvedTargets.nextMemorizationCard.target.guidance && (
                <p className="rounded-lg border border-toska-100 bg-white px-3 py-2 text-xs text-slate-700">
                  <strong>Petunjuk menghafal:</strong>{' '}
                  {resolvedTargets.nextMemorizationCard.target.guidance}
                </p>
              )}
              {resolvedTargets.nextMemorizationCard.derivedStatus !== 'terverifikasi' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingPracticeId === resolvedTargets.nextMemorizationCard.target.id}
                    onClick={() =>
                      void handleSavePractice(
                        resolvedTargets.nextMemorizationCard!.target.id,
                        'sedang_dipelajari'
                      )
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      resolvedTargets.nextMemorizationCard.practiceNote?.practiceStatus ===
                      'sedang_dipelajari'
                        ? 'border-sky-600 bg-sky-50 text-sky-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    Sedang Dipelajari
                  </button>
                  <button
                    type="button"
                    disabled={savingPracticeId === resolvedTargets.nextMemorizationCard.target.id}
                    onClick={() =>
                      void handleSavePractice(
                        resolvedTargets.nextMemorizationCard!.target.id,
                        'siap_disetorkan'
                      )
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      resolvedTargets.nextMemorizationCard.practiceNote?.practiceStatus ===
                      'siap_disetorkan'
                        ? 'border-toska-700 bg-toska-700 text-white'
                        : 'border-toska-300 bg-toska-50 text-toska-800'
                    }`}
                  >
                    Siap Disetorkan (Info Rumah)
                  </button>
                </div>
              )}
              {practiceFeedback && (
                <p className="text-[11px] font-medium text-toska-800">{practiceFeedback}</p>
              )}
            </section>
          )}

          {/* Separated Progress: Target vs Program/Juz */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-500">A. Progres Target Kelas</p>
                  <p className="text-lg font-bold text-slate-900">
                    {resolvedTargets.hasClassTargets
                      ? `${resolvedTargets.classTargetPct}%`
                      : 'Belum ada target'}
                  </p>
                </div>
                <CheckCircle2 className="h-5 w-5 text-toska-600 shrink-0" />
              </div>
              {resolvedTargets.hasClassTargets && (
                <>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-toska-100">
                    <div
                      className="h-full rounded-full bg-toska-600"
                      style={{ width: `${Math.min(100, resolvedTargets.classTargetPct)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {resolvedTargets.classTargetCoveredVerses} / {resolvedTargets.classTargetTotalVerses} ayat unik terverifikasi
                    {resolvedTargets.isClassTargetAchieved ? ' · Target kelas tercapai!' : ''}
                  </p>
                </>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
              <p className="text-xs font-semibold text-slate-500">B. Progres Program / Juz</p>
              <div className="space-y-2">
                {programStages.map((st) => {
                  const meta = TAHFIDZ_STAGE_STATUS_META[st.displayStatus];
                  return (
                    <div key={st.program.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                          {!st.isUnlocked && <Lock className="h-3 w-3 text-slate-400" />}
                          {st.program.shortLabel}
                        </span>
                        <span className="font-mono text-slate-600">
                          {st.progress.verifiedVerses}/{st.progress.totalVerses} ({st.progress.pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${Math.min(100, st.progress.pct)}%` }}
                        />
                      </div>
                      <p className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                        {st.isUnlocked ? meta.label : 'Menunggu verifikasi tahap sebelumnya'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 8 Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <MetricCard
              icon={<BookOpenCheck className="h-4 w-4 text-toska-700" />}
              label="Ayat Unik Terverifikasi"
              value={String(summary.totalUniqueVerifiedVerses)}
            />
            <MetricCard
              icon={<BookMarked className="h-4 w-4 text-emerald-700" />}
              label="Surah Terverifikasi"
              value={String(summary.totalVerifiedSurahs)}
            />
            <MetricCard
              icon={<CalendarDays className="h-4 w-4 text-toska-700" />}
              label="Setoran Bulan Ini"
              value={String(summary.currentMonthNewSetoranCount)}
            />
            <MetricCard
              icon={<Repeat className="h-4 w-4 text-teal-700" />}
              label="Kegiatan Murajaah"
              value={String(summary.murajaahCount)}
            />
            <MetricCard
              icon={<Clock className="h-4 w-4 text-slate-500" />}
              label="Menunggu Pemeriksaan"
              value={String(summary.waitingReviewCount)}
              hint="Semua catatan telah diperiksa"
            />
            <MetricCard
              icon={<HeartHandshake className="h-4 w-4 text-amber-700" />}
              label="Perlu Penguatan"
              value={String(summary.needsStrengtheningCount)}
            />
            <MetricCard
              icon={<RefreshCw className="h-4 w-4 text-rose-600" />}
              label="Perlu Setoran Ulang"
              value={String(summary.needsRepeatCount)}
            />
            <MetricCard
              icon={<CalendarDays className="h-4 w-4 text-slate-600" />}
              label="Setoran Terakhir"
              value={summary.latestDate ? formatIndonesianDate(summary.latestDate) : 'Belum ada'}
              compact
            />
          </div>

          {/* Verified surahs list */}
          {summary.verifiedSurahList.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Surah yang Memiliki Hafalan Terverifikasi
              </h3>
              <div className="flex flex-wrap gap-2">
                {summary.verifiedSurahList.map((s) => (
                  <span
                    key={s.surahNumber}
                    className="rounded-lg border border-toska-200 bg-toska-50 px-2.5 py-1 text-xs font-semibold text-toska-900"
                  >
                    {s.surahNumber}. {s.nameLatin}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Target list */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-toska-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Target &amp; Rekomendasi Guru
              </h3>
            </div>
            {summary.targetProgressList.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada target hafalan yang dipublikasikan guru pada tahun ajaran ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary.targetProgressList.map((tp) => (
                  <div
                    key={tp.target.id}
                    className="rounded-xl border border-slate-200 bg-[#fbf9f3] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Q.S. {tp.surahLabel} · {tp.rangeLabel}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {tp.target.scope === 'student' ? 'Target Individual' : 'Target Kelas'} ·
                          Semester {tp.target.semester === 'ganjil' ? 'Ganjil' : 'Genap'}
                          {tp.target.dueDate
                            ? ` · Tenggat ${formatIndonesianDate(tp.target.dueDate)}`
                            : ''}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-toska-800">{tp.pct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-toska-600"
                        style={{ width: `${Math.min(100, tp.pct)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Tercapai <strong>{tp.coveredVerses}</strong> ayat · Sisa target{' '}
                      <strong>{tp.remainingVerses}</strong> ayat.
                    </p>
                    {tp.target.notes && (
                      <p className="rounded-lg border border-toska-100 bg-white px-2.5 py-1.5 text-[11px] text-slate-700">
                        <strong>Catatan pendampingan:</strong> {tp.target.notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* RIWAYAT SETORAN & MURAJAAH */}
      {(subTab === 'setoran' || subTab === 'murajaah') && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              aria-label="Filter surah"
              value={surahFilter}
              onChange={(e) =>
                setSurahFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
            >
              <option value="all">Semua Surah</option>
              {summary.surahOptions.map((s) => (
                <option key={s.surahNumber} value={s.surahNumber}>
                  {s.surahNumber}. {s.nameLatin}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as ParentTahfidzDisplayStatus | 'all')
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
            >
              <option value="all">Semua Status</option>
              <option value="terverifikasi">Terverifikasi</option>
              <option value="perlu_penguatan">Perlu Penguatan</option>
              <option value="perlu_setoran_ulang">Perlu Setoran Ulang</option>
            </select>
            <input
              type="month"
              aria-label="Filter bulan"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
            />
          </div>

          {subTab === 'setoran' ? (
            filteredSetoran.length === 0 ? (
              <EmptyState
                icon={<BookMarked className="h-5 w-5" />}
                title="Belum ada riwayat setoran hafalan baru"
                description="Setoran yang telah diperiksa guru untuk anak ini akan tampil di sini."
              />
            ) : (
              <div className="space-y-3">
                {filteredSetoran.map((item) => (
                  <TahfidzRecordCard key={item.record.id} item={item} />
                ))}
              </div>
            )
          ) : filteredMurajaah.length === 0 ? (
            <EmptyState
              icon={<Repeat className="h-5 w-5" />}
              title="Belum ada riwayat murajaah"
              description="Kegiatan pengulangan hafalan (murajaah) yang dicatat guru akan tampil terpisah di sini."
            />
          ) : (
            <div className="space-y-3">
              {filteredMurajaah.map((item) => (
                <TahfidzRecordCard key={item.record.id} item={item} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* CATATAN GURU & SERTIFIKAT */}
      {subTab === 'catatan' && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-toska-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Catatan Apresiasi &amp; Pembinaan Guru
              </h3>
            </div>
            {recordsWithNotes.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada catatan khusus dari guru pada riwayat setoran tahun ajaran ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recordsWithNotes.slice(0, 15).map((item) => (
                  <div key={item.record.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-800">
                        Q.S. {item.surahLabel} ({item.rangeLabel}) · {item.kindLabel}
                      </span>
                      <span>{formatIndonesianDate(item.record.date)}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      &ldquo;{item.record.notes}&rdquo;
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Penguji: {item.record.examinerName || 'Guru PAI'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-toska-200 bg-[#fbf9f3] p-4 space-y-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-toska-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Sertifikat Tahfidz Resmi
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Belum ada sertifikat Tahfidz yang diterbitkan secara resmi untuk {selectedChild.studentName}.
              Sistem hanya akan menampilkan sertifikat yang telah disahkan dan diterbitkan oleh sekolah agar draf internal tidak tampil ke orang tua.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function MetricCard({
  icon,
  label,
  value,
  hint,
  compact,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
  compact?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-1">
      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <p className={`${compact ? 'text-xs' : 'text-xl'} font-bold text-slate-900 leading-tight`}>
        {value}
      </p>
      {hint && <p className="text-[10px] text-slate-400">{hint}</p>}
    </div>
  );
}

function TahfidzRecordCard({ item }: { item: ParentTahfidzAnnotatedRecord }) {
  const { record, displayStatus, kindLabel, surahLabel, rangeLabel } = item;
  const meta = PARENT_TAHFIDZ_STATUS_META[displayStatus];

  return (
    <article className="rounded-xl border border-slate-200 bg-[#fbf9f3]/60 p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-slate-900">
            Q.S. {surahLabel} · {rangeLabel} ({record.verseCount} ayat)
          </p>
          <p className="text-[11px] text-slate-600">
            {formatIndonesianDate(record.date)} · {kindLabel}
            {record.examinerName ? ` · Penguji: ${record.examinerName}` : ''}
          </p>
        </div>
        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.className}`}>
          {meta.label}
        </span>
      </div>

      {/* 5 official teacher-assigned rubric scores (never recomputed or altered) */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
        {[
          { label: 'Kelancaran', val: record.fluencyScore },
          { label: 'Ketepatan', val: record.accuracyScore },
          { label: 'Tajwid', val: record.tajwidScore },
          { label: 'Makhraj', val: record.makhrajScore },
          { label: 'Adab', val: record.adabScore },
          { label: 'Rata-rata', val: record.averageScore, highlight: true },
        ].map((sc) => (
          <div
            key={sc.label}
            className={`rounded-lg border px-1.5 py-1.5 ${
              sc.highlight
                ? 'border-toska-200 bg-toska-50 text-toska-900'
                : 'border-slate-200 bg-white text-slate-800'
            }`}
          >
            <p className="text-[10px] text-slate-500">{sc.label}</p>
            <p className="text-xs font-bold">{sc.val}</p>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-slate-700">
        <strong>Predikat:</strong> {TAHFIDZ_PREDICATE_LABELS[record.predicate]}
      </p>

      {record.notes && (
        <p className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700">
          <strong>Catatan guru:</strong> {record.notes}
        </p>
      )}
    </article>
  );
}
