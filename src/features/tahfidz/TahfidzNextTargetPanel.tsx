import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Users,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import {
  TAHFIDZ_STAGE_STATUS_META,
  TAHFIDZ_TARGET_KIND_LABELS,
  TAHFIDZ_TARGET_STATUS_META,
  computeStudentProgramStages,
  computeTeacherTahfidzOverview,
  resolveStudentTargets,
  suggestNextMemorizationTarget,
} from '../../utils/tahfidzProgramUtils';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type { TahfidzTargetPrefill } from './TahfidzTargetModal';
import type {
  ClassRoom,
  SemesterType,
  Student,
  TahfidzPracticeNote,
  TahfidzProgram,
  TahfidzRecord,
  TahfidzStageVerification,
  TahfidzTarget,
} from '../../types';

interface TahfidzNextTargetPanelProps {
  students: Student[];
  classes: ClassRoom[];
  programs: TahfidzProgram[];
  targets: TahfidzTarget[];
  records: TahfidzRecord[];
  verifications: TahfidzStageVerification[];
  practiceNotes: TahfidzPracticeNote[];
  pendingQueueCount: number;
  classFilter: string;
  searchQuery: string;
  defaultSemester: SemesterType;
  canEditAcademic: boolean;
  onOpenNewTarget: (prefill: TahfidzTargetPrefill) => void;
  onEditTarget: (target: TahfidzTarget) => void;
  onTogglePublish: (target: TahfidzTarget) => Promise<void>;
  onMarkNext: (target: TahfidzTarget, allTargets: TahfidzTarget[]) => Promise<void>;
  onOpenStageVerify: (
    student: Student,
    classRoom: ClassRoom,
    program: TahfidzProgram,
    verifiedVerses: number,
    existing: TahfidzStageVerification | null
  ) => void;
  onOpenHistory: (target: TahfidzTarget) => void;
  onAddCustomProgram?: () => void;
}

type StudentFilterMode =
  | 'all'
  | 'achieved'
  | 'additional'
  | 'strengthening'
  | 'awaiting_juz'
  | 'ready_from_home';

export function TahfidzNextTargetPanel({
  students,
  classes,
  programs,
  targets,
  records,
  verifications,
  practiceNotes,
  pendingQueueCount,
  classFilter,
  searchQuery,
  defaultSemester,
  canEditAcademic,
  onOpenNewTarget,
  onEditTarget,
  onTogglePublish,
  onMarkNext,
  onOpenStageVerify,
  onOpenHistory,
  onAddCustomProgram,
}: TahfidzNextTargetPanelProps) {
  const [statusFilter, setStatusFilter] = useState<StudentFilterMode>('all');
  const [programFilter, setProgramFilter] = useState<string>('all');
  const [busyTargetId, setBusyTargetId] = useState<string | null>(null);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const classStudents = useMemo(
    () =>
      students.filter((s) =>
        classFilter === 'all' ? true : s.currentClassId === classFilter
      ),
    [students, classFilter]
  );

  const overview = useMemo(
    () =>
      computeTeacherTahfidzOverview({
        students: classStudents,
        targets,
        records,
        programs,
        verifications,
        pendingQueueCount,
      }),
    [classStudents, targets, records, programs, verifications, pendingQueueCount]
  );

  const studentRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const recsByStu = new Map<string, TahfidzRecord[]>();
    for (const r of records) {
      const arr = recsByStu.get(r.studentId) || [];
      arr.push(r);
      recsByStu.set(r.studentId, arr);
    }
    const versByStu = new Map<string, TahfidzStageVerification[]>();
    for (const v of verifications) {
      const arr = versByStu.get(v.studentId) || [];
      arr.push(v);
      versByStu.set(v.studentId, arr);
    }

    return classStudents
      .filter((s) => {
        if (!q) return true;
        const clsName = classMap.get(s.currentClassId)?.name || '';
        return `${s.fullName} ${s.nis} ${clsName}`.toLowerCase().includes(q);
      })
      .map((student) => {
        const stuRecords = recsByStu.get(student.id) || [];
        const stuVers = versByStu.get(student.id) || [];
        const resolved = resolveStudentTargets({
          studentId: student.id,
          classId: student.currentClassId,
          allTargets: targets,
          studentRecords: stuRecords,
          practiceNotes,
        });
        const stages = computeStudentProgramStages({
          programs,
          studentRecords: stuRecords,
          verifications: stuVers,
        });
        // Highest unlocked, unverified program is the student's active stage
        const activeStage =
          stages.find((st) => st.isUnlocked && st.displayStatus !== 'terverifikasi') ||
          stages[stages.length - 1] ||
          null;
        const suggestion = activeStage
          ? suggestNextMemorizationTarget({
              program: activeStage.program,
              studentRecords: stuRecords,
              activeTargets: [
                ...resolved.studentTargets.map((d) => d.target),
                ...resolved.effectiveClassTargets.map((d) => d.target),
              ],
            })
          : null;
        const hasReadyFromHome = practiceNotes.some(
          (n) => n.studentId === student.id && n.practiceStatus === 'siap_disetorkan'
        );
        const needsStrengthening =
          resolved.effectiveClassTargets.some((d) => d.derivedStatus === 'perlu_penguatan') ||
          resolved.studentTargets.some((d) => d.derivedStatus === 'perlu_penguatan') ||
          stuRecords.some((r) => r.status === 'ulang');
        const awaitingJuz = stages.some((st) => st.displayStatus === 'menunggu_verifikasi');

        return {
          student,
          classRoom: classMap.get(student.currentClassId) || null,
          resolved,
          stages,
          activeStage,
          suggestion,
          hasReadyFromHome,
          needsStrengthening,
          awaitingJuz,
        };
      })
      .filter((row) => {
        if (programFilter !== 'all' && row.activeStage?.program.id !== programFilter) {
          return false;
        }
        if (statusFilter === 'achieved') return row.resolved.isClassTargetAchieved;
        if (statusFilter === 'additional') return row.resolved.hasAdditionalOrExtendedTarget;
        if (statusFilter === 'strengthening') return row.needsStrengthening;
        if (statusFilter === 'awaiting_juz') return row.awaitingJuz;
        if (statusFilter === 'ready_from_home') return row.hasReadyFromHome;
        return true;
      })
      .sort((a, b) => {
        if (a.student.currentGrade !== b.student.currentGrade) {
          return a.student.currentGrade - b.student.currentGrade;
        }
        return a.student.fullName.localeCompare(b.student.fullName, 'id');
      });
  }, [
    classStudents,
    searchQuery,
    classMap,
    records,
    verifications,
    targets,
    practiceNotes,
    programs,
    programFilter,
    statusFilter,
  ]);

  async function runTargetAction(id: string, fn: () => Promise<void>) {
    setBusyTargetId(id);
    try {
      await fn();
    } finally {
      setBusyTargetId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* 7-KPI Teacher Overview */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <StatTile icon={<Users className="h-3.5 w-3.5 text-slate-600" />} label="Total Siswa" value={overview.totalStudents} />
        <StatTile icon={<Target className="h-3.5 w-3.5 text-toska-700" />} label="Punya Target" value={overview.withActiveTargetCount} />
        <StatTile icon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />} label="Target Tercapai" value={overview.classTargetAchievedCount} />
        <StatTile icon={<Star className="h-3.5 w-3.5 text-teal-700" />} label="Target Tambahan" value={overview.additionalTargetCount} />
        <StatTile icon={<Clock className="h-3.5 w-3.5 text-amber-700" />} label="Menunggu Cek" value={overview.pendingReviewCount} />
        <StatTile icon={<AlertTriangle className="h-3.5 w-3.5 text-rose-600" />} label="Perlu Penguatan" value={overview.needsStrengtheningCount} />
        <StatTile icon={<ShieldCheck className="h-3.5 w-3.5 text-indigo-700" />} label="Verifikasi Juz" value={overview.awaitingStageVerificationCount} />
      </section>

      {/* School Tahfidz Program Ladder */}
      <section className="rounded-2xl border border-toska-200 bg-[#fbf9f3] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Kebijakan Tahapan Program Tahfidz Sekolah
            </h2>
            <p className="text-xs text-slate-600">
              114 surah tetap tersedia sebagai master Al-Qur&apos;an, bukan target wajib. Tahap utama: <strong>Juz 30 → Juz 29 → Juz 1</strong> (dibuka lewat verifikasi guru).
            </p>
          </div>
          {canEditAcademic && onAddCustomProgram && (
            <button
              type="button"
              onClick={onAddCustomProgram}
              className="inline-flex items-center gap-1.5 rounded-lg border border-toska-300 bg-white px-3 py-1.5 text-xs font-semibold text-toska-800 hover:bg-toska-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Program Pengembangan
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {programs.map((prog) => (
            <div key={prog.id} className="rounded-xl border border-toska-200/80 bg-white p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-toska-700">
                  {prog.stageLabel}
                </span>
                <span className="text-[11px] font-mono font-semibold text-slate-500">
                  {prog.totalVerses} ayat
                </span>
              </div>
              <p className="text-xs font-bold text-slate-900">{prog.name}</p>
              <p className="text-[11px] text-slate-500 line-clamp-2">{prog.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sub-filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter program tahfidz"
          value={programFilter}
          onChange={(e) => setProgramFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">Semua Program/Juz</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.shortLabel}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter status target siswa"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StudentFilterMode)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="all">Semua Status Siswa</option>
          <option value="achieved">Target Kelas Tercapai</option>
          <option value="additional">Menjalankan Target Tambahan</option>
          <option value="strengthening">Perlu Penguatan</option>
          <option value="awaiting_juz">Menunggu Verifikasi Juz</option>
          <option value="ready_from_home">Info Rumah: Siap Disetorkan</option>
        </select>
      </div>

      {/* Student Next Memorization & Juz Stage Cards */}
      {studentRows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="Tidak ada peserta didik sesuai filter"
            description="Ubah filter kelas, program, atau status untuk melihat pengaturan Hafalan Berikutnya."
          />
        </div>
      ) : (
        <div className="space-y-3.5">
          {studentRows.map((row) => {
            const { student, classRoom, resolved, stages, activeStage, suggestion } = row;
            const nextCard = resolved.nextMemorizationCard;
            return (
              <article
                key={student.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5"
              >
                {/* Header row */}
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{student.fullName}</h3>
                      {resolved.isClassTargetAchieved && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Target Kelas Tercapai
                        </span>
                      )}
                      {resolved.hasAdditionalOrExtendedTarget && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                          <Star className="h-3 w-3" />
                          Target Tambahan
                        </span>
                      )}
                      {row.hasReadyFromHome && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                          Info Rumah: Siap Setor
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {classRoom?.name || `Kelas ${student.currentGrade}`} · Program aktif:{' '}
                      <strong>{activeStage?.program.shortLabel || 'Juz 30'}</strong>
                      {resolved.hasClassTargets
                        ? ` · Target kelas: ${resolved.classTargetCoveredVerses}/${resolved.classTargetTotalVerses} ayat (${resolved.classTargetPct}%)`
                        : ' · Belum ada target kelas'}
                    </p>
                  </div>

                  {canEditAcademic && classRoom && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenNewTarget({
                            scope: 'student',
                            classId: classRoom.id,
                            studentId: student.id,
                            semester: defaultSemester,
                            programId: activeStage?.program.id || 'juz-30',
                            targetKind: resolved.isClassTargetAchieved ? 'tambahan' : 'reguler',
                            surahNumber: suggestion?.surahNumber ?? 114,
                            startVerse: suggestion?.startVerse ?? 1,
                            endVerse: suggestion?.endVerse ?? 6,
                            isPublished: true,
                            isNextMemorization: true,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-toska-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-toska-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {resolved.isClassTargetAchieved ? 'Target Tambahan' : 'Tetapkan Manual'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Progress Bars + Next Memorization Preview */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                  {/* Active Next Memorization Card Preview */}
                  <div className="lg:col-span-6 rounded-xl border border-toska-200 bg-[#fbf9f3] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-toska-800">
                        Hafalan Berikutnya (Tampil ke Orang Tua)
                      </p>
                      {nextCard && (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                            TAHFIDZ_TARGET_STATUS_META[nextCard.derivedStatus].badgeClass
                          }`}
                        >
                          {TAHFIDZ_TARGET_STATUS_META[nextCard.derivedStatus].label}
                        </span>
                      )}
                    </div>

                    {nextCard ? (
                      <>
                        <p className="text-sm font-bold text-slate-900">
                          Q.S. {nextCard.surahLabel} ({nextCard.target.surahNumber}) · {nextCard.rangeLabel}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({nextCard.totalVerses} ayat)
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {nextCard.target.scope === 'student' ? 'Target Individual' : 'Target Kelas'} ·{' '}
                          {TAHFIDZ_TARGET_KIND_LABELS[nextCard.kind]} ·{' '}
                          {nextCard.target.isPublished === false ? 'Draf Internal' : 'Publik di Portal'}
                          {nextCard.target.dueDate
                            ? ` · Tenggat ${formatIndonesianDate(nextCard.target.dueDate)}`
                            : ''}
                        </p>
                        {nextCard.practiceNote && (
                          <p className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] text-sky-900">
                            <strong>Info latihan rumah ({nextCard.practiceNote.updatedByName}):</strong>{' '}
                            {nextCard.practiceNote.practiceStatus === 'siap_disetorkan'
                              ? 'Siap disetorkan'
                              : 'Sedang dipelajari'}
                            {nextCard.practiceNote.note ? ` — "${nextCard.practiceNote.note}"` : ''}
                          </p>
                        )}
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-toska-600"
                            style={{ width: `${Math.min(100, nextCard.pct)}%` }}
                          />
                        </div>
                        {canEditAcademic && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={busyTargetId === nextCard.target.id}
                              onClick={() =>
                                void runTargetAction(nextCard.target.id, () =>
                                  onTogglePublish(nextCard.target)
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {nextCard.target.isPublished === false ? (
                                <>
                                  <Eye className="h-3 w-3" /> Publikasikan
                                </>
                              ) : (
                                <>
                                  <EyeOff className="h-3 w-3" /> Jadikan Draf
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditTarget(nextCard.target)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-toska-700 hover:bg-toska-50"
                            >
                              Ubah Target
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenHistory(nextCard.target)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              Histori
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Belum ada target aktif yang ditetapkan untuk {student.fullName}.
                      </p>
                    )}
                  </div>

                  {/* Usulan Otomatis (never auto-activated) */}
                  <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      <Sparkles className="h-3.5 w-3.5 text-toska-600" />
                      <span>Usulan Otomatis (Perlu Persetujuan Guru)</span>
                    </div>
                    {suggestion ? (
                      <>
                        <p className="text-sm font-bold text-slate-900">
                          Q.S. {suggestion.surahName} ({suggestion.surahNumber}) · Ayat{' '}
                          {suggestion.startVerse}–{suggestion.endVerse}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ({suggestion.verseCount} ayat)
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-600">{suggestion.reason}</p>
                        {canEditAcademic && classRoom && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenNewTarget({
                                scope: 'student',
                                classId: classRoom.id,
                                studentId: student.id,
                                semester: defaultSemester,
                                programId: suggestion.programId,
                                targetKind: resolved.isClassTargetAchieved ? 'tambahan' : 'lanjutan',
                                surahNumber: suggestion.surahNumber,
                                startVerse: suggestion.startVerse,
                                endVerse: suggestion.endVerse,
                                isPublished: true,
                                isNextMemorization: true,
                                notes: suggestion.reason,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-toska-300 bg-white px-3 py-1.5 text-xs font-semibold text-toska-800 hover:bg-toska-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Setujui / Ubah Usulan
                          </button>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Seluruh ayat dalam program aktif telah terverifikasi atau tercakup dalam target aktif. Lakukan verifikasi penyelesaian juz untuk membuka tahap berikutnya.
                      </p>
                    )}

                    {/* Extra individual target quick list */}
                    {resolved.studentTargets.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/80 space-y-1">
                        <p className="text-[10px] font-bold uppercase text-slate-500">
                          Target Individual Aktif ({resolved.studentTargets.length})
                        </p>
                        {resolved.studentTargets.map((st) => (
                          <div
                            key={st.target.id}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="truncate text-slate-700">
                              Q.S. {st.surahLabel} ({st.rangeLabel}) · {TAHFIDZ_TARGET_KIND_LABELS[st.kind]} ({st.pct}%)
                            </span>
                            {canEditAcademic && !st.target.isNextMemorization && (
                              <button
                                type="button"
                                disabled={busyTargetId === st.target.id}
                                onClick={() =>
                                  void runTargetAction(st.target.id, () =>
                                    onMarkNext(st.target, targets)
                                  )
                                }
                                className="shrink-0 text-toska-700 font-semibold hover:underline"
                              >
                                Jadikan Berikutnya
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Program Stage Ladder (Juz 30 -> Juz 29 -> Juz 1) */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {stages.map((st) => {
                    const meta = TAHFIDZ_STAGE_STATUS_META[st.displayStatus];
                    return (
                      <div
                        key={st.program.id}
                        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]"
                      >
                        {st.isUnlocked ? (
                          <Award className="h-3.5 w-3.5 text-toska-700 shrink-0" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        )}
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">{st.program.shortLabel}</span>
                            <span className="font-mono text-slate-600">
                              {st.progress.verifiedVerses}/{st.progress.totalVerses} ({st.progress.pct}%)
                            </span>
                          </div>
                          <span className={`inline-block mt-0.5 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                            {st.isUnlocked ? meta.label : 'Terkunci (Perlu Verifikasi Tahap Sebelumnya)'}
                          </span>
                        </div>
                        {canEditAcademic && classRoom && st.isUnlocked && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenStageVerify(
                                student,
                                classRoom,
                                st.program,
                                st.progress.verifiedVerses,
                                st.verification
                              )
                            }
                            className="ml-1 rounded-lg border border-toska-200 bg-white px-2 py-1 text-[10px] font-semibold text-toska-800 hover:bg-toska-50"
                          >
                            {st.verification ? 'Lihat/Ubah' : 'Verifikasi'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StatTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">{value}</p>
    </div>
  );
}
