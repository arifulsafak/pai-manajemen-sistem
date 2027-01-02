import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import { formatIndonesianDate } from '../../utils/syncLogic';
import {
  TAHFIDZ_PASSING_SCORE,
  TAHFIDZ_PREDICATE_LABELS,
  TAHFIDZ_QUICK_NOTES,
  TAHFIDZ_RUBRIC_LEVELS,
} from '../../utils/constants';
import { QURAN_SURAHS, getSurahMeta } from '../../utils/quranSurahs';
import {
  computeDailyClassDepositStatuses,
  computeLevel4Evaluation,
  findDuplicateTahfidzRecord,
  getLocalTodayIso,
  getNextStudentInRoster,
  validateTahfidzRecordForm,
  type DailyDepositStatus,
  type TahfidzLevel,
  type TahfidzLevelScores,
} from '../../utils/tahfidzUtils';
import type {
  ClassRoom,
  OfflineQueueItem,
  SemesterType,
  Student,
  TahfidzEntryType,
  TahfidzRecord,
  TahfidzRecordFormInput,
  TahfidzTarget,
} from '../../types';

export type QuickInputMode = 'individual' | 'class';

export interface SaveQuickRecordResult {
  status: 'synced' | 'queued';
  message?: string;
}

interface TahfidzQuickInputProps {
  academicYearId: string;
  defaultSemester: SemesterType;
  defaultExaminerName: string;
  classes: ClassRoom[];
  students: Student[];
  targets: TahfidzTarget[];
  records: TahfidzRecord[];
  syncItems: OfflineQueueItem[];
  isOnline: boolean;
  isSyncing: boolean;
  canEditAcademic: boolean;
  onSyncNow: () => Promise<{ synced: number; failed: number; conflicts: number }>;
  onSaveRecord: (
    input: TahfidzRecordFormInput,
    student: Student,
    classRoom: ClassRoom
  ) => Promise<SaveQuickRecordResult>;
  onEditExistingRecord: (record: TahfidzRecord) => void;
  onOpenHistory: () => void;
}

const RUBRIC_COMPONENTS: Array<{
  key: keyof TahfidzLevelScores;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  { key: 'fluency', label: 'Kelancaran', shortLabel: 'K', hint: 'Lancar tanpa banyak jeda' },
  { key: 'accuracy', label: 'Ketepatan Hafalan', shortLabel: 'Kt', hint: 'Tepat ayat, urutan & harakat' },
  { key: 'tajwid', label: 'Tajwid', shortLabel: 'Tj', hint: 'Mad, ghunnah, idgham, waqaf' },
  { key: 'makhraj', label: 'Makhraj', shortLabel: 'Mk', hint: 'Tempat keluar & sifat huruf' },
  { key: 'adab', label: 'Adab', shortLabel: 'Ad', hint: 'Sikap, fokus & penghormatan' },
];

const DEFAULT_LEVELS: TahfidzLevelScores = {
  fluency: 3,
  accuracy: 3,
  tajwid: 3,
  makhraj: 3,
  adab: 4,
};

function levelButtonStyles(level: TahfidzLevel, selected: boolean): string {
  if (!selected) {
    return 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
  }
  switch (level) {
    case 4:
      return 'border-toska-600 bg-toska-600 text-white shadow-sm';
    case 3:
      return 'border-blue-600 bg-blue-600 text-white shadow-sm';
    case 2:
      return 'border-amber-500 bg-amber-500 text-white shadow-sm';
    case 1:
      return 'border-[#c44536] bg-[#c44536] text-white shadow-sm';
  }
}

export function TahfidzQuickInput({
  academicYearId,
  defaultSemester,
  defaultExaminerName,
  classes,
  students,
  targets,
  records,
  syncItems,
  isOnline,
  isSyncing,
  canEditAcademic,
  onSyncNow,
  onSaveRecord,
  onEditExistingRecord,
  onOpenHistory,
}: TahfidzQuickInputProps) {
  const [mode, setMode] = useState<QuickInputMode>('individual');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [rosterSearch, setRosterSearch] = useState<string>('');
  const [rosterFilter, setRosterFilter] = useState<'all' | DailyDepositStatus>('all');

  const [date, setDate] = useState<string>(() => getLocalTodayIso());
  const [entryType, setEntryType] = useState<TahfidzEntryType>('setoran');
  const [semester, setSemester] = useState<SemesterType>(defaultSemester);
  const [surahNumber, setSurahNumber] = useState<number>(112);
  const [surahSearch, setSurahSearch] = useState<string>('');
  const [startVerse, setStartVerse] = useState<number>(1);
  const [endVerse, setEndVerse] = useState<number>(4);
  const [targetId, setTargetId] = useState<string>('');
  const [levels, setLevels] = useState<TahfidzLevelScores>(DEFAULT_LEVELS);
  const [notes, setNotes] = useState<string>('');
  const [examinerName, setExaminerName] = useState<string>(defaultExaminerName);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmDuplicate, setConfirmDuplicate] = useState<boolean>(false);
  const [savingAction, setSavingAction] = useState<'next' | 'done' | null>(null);
  const [lastFeedback, setLastFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [lastSavedStudent, setLastSavedStudent] = useState<{
    id: string;
    name: string;
    status: 'synced' | 'queued';
    surahLabel: string;
    entryType: TahfidzEntryType;
    date: string;
    score: number;
  } | null>(null);

  const submittingRef = useRef(false);
  const formTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSemester(defaultSemester);
  }, [defaultSemester]);

  useEffect(() => {
    if (!examinerName && defaultExaminerName) {
      setExaminerName(defaultExaminerName);
    }
  }, [defaultExaminerName, examinerName]);

  // Default to first class when classes load
  useEffect(() => {
    if (!selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    } else if (
      selectedClassId &&
      classes.length > 0 &&
      !classes.some((c) => c.id === selectedClassId)
    ) {
      setSelectedClassId(classes[0].id);
    }
  }, [classes, selectedClassId]);

  // Reset duplicate override whenever key identity fields change
  useEffect(() => {
    setConfirmDuplicate(false);
  }, [selectedStudentId, date, entryType, surahNumber, startVerse, endVerse]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  );

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.status === 'active' && s.currentClassId === selectedClassId)
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id')),
    [students, selectedClassId]
  );

  const { rows: rosterRows, summary: rosterSummary } = useMemo(
    () =>
      computeDailyClassDepositStatuses(
        classStudents,
        records,
        syncItems,
        date,
        entryType,
        academicYearId
      ),
    [classStudents, records, syncItems, date, entryType, academicYearId]
  );

  const pendingTahfidzCount = useMemo(
    () =>
      syncItems.filter(
        (i) =>
          i.entityType === 'tahfidzRecord' &&
          (i.status === 'pending' || i.status === 'failed' || i.status === 'conflict')
      ).length,
    [syncItems]
  );

  // Keep selected student valid for chosen class
  useEffect(() => {
    if (classStudents.length === 0) {
      setSelectedStudentId('');
      return;
    }
    if (!classStudents.some((s) => s.id === selectedStudentId)) {
      const firstUnsetor = rosterRows.find((r) => r.status === 'belum_setor')?.student;
      setSelectedStudentId((firstUnsetor || classStudents[0]).id);
    }
  }, [classStudents, rosterRows, selectedStudentId]);

  const selectedStudentRow = useMemo(
    () => rosterRows.find((r) => r.student.id === selectedStudentId) || null,
    [rosterRows, selectedStudentId]
  );
  const selectedStudent = selectedStudentRow?.student || null;
  const selectedSurah = getSurahMeta(surahNumber) || null;

  const filteredRosterRows = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return rosterRows.filter((r) => {
      if (rosterFilter !== 'all' && r.status !== rosterFilter) return false;
      if (q) {
        return (
          r.student.fullName.toLowerCase().includes(q) ||
          (r.student.nis || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rosterRows, rosterFilter, rosterSearch]);

  const filteredSurahs = useMemo(() => {
    const q = surahSearch.trim().toLowerCase();
    if (!q) return QURAN_SURAHS;
    return QURAN_SURAHS.filter((s) =>
      `${s.surahNumber} ${s.nameLatin} ${s.juzHint}`.toLowerCase().includes(q)
    );
  }, [surahSearch]);

  const matchingTargets = useMemo(() => {
    if (!selectedClassId) return [];
    return targets.filter(
      (t) =>
        (t.scope === 'class' && t.classId === selectedClassId) ||
        (selectedStudent && t.scope === 'student' && t.studentId === selectedStudent.id)
    );
  }, [targets, selectedClassId, selectedStudent]);

  const evaluation = useMemo(() => computeLevel4Evaluation(levels), [levels]);

  const getStudentRecentHistory = useMemo(() => {
    return (studentId: string) => {
      if (!studentId) return [];
      const savedRows = records
        .filter((r) => r.studentId === studentId && r.academicYearId === academicYearId)
        .map((r) => ({
          id: r.id,
          date: r.date,
          entryType: r.entryType,
          surahLabel: `${r.surahName} (${r.startVerse}–${r.endVerse})`,
          score: r.averageScore,
          status: r.status,
          pendingSync: false,
          record: r as TahfidzRecord | null,
        }));

      const queuedRows = syncItems
        .filter((item) => {
          if (item.entityType !== 'tahfidzRecord') return false;
          if (item.status === 'synced') return false;
          if (item.operation !== 'create') return false;
          const p = item.payload as Record<string, unknown>;
          const inp = p?.input as Partial<TahfidzRecordFormInput> | undefined;
          return (
            p?.academicYearId === academicYearId &&
            inp?.studentId === studentId
          );
        })
        .map((item) => {
          const p = item.payload as Record<string, unknown>;
          const inp = (p?.input || {}) as Partial<TahfidzRecordFormInput>;
          const surahName = String(p?.surahName || `Surah ${inp.surahNumber || ''}`);
          return {
            id: `q-${item.clientTxId}`,
            date: String(inp.date || ''),
            entryType: (inp.entryType || 'setoran') as TahfidzEntryType,
            surahLabel: `${surahName} (${inp.startVerse || 1}–${inp.endVerse || 1})`,
            score: Number(p?.averageScore || 0),
            status: (p?.status || 'lulus') as 'lulus' | 'ulang',
            pendingSync: true,
            record: null as TahfidzRecord | null,
          };
        });

      const merged = [...queuedRows, ...savedRows];
      merged.sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        if (a.pendingSync !== b.pendingSync) return a.pendingSync ? -1 : 1;
        return 0;
      });
      return merged.slice(0, 5);
    };
  }, [records, syncItems, academicYearId]);

  const currentStudentHistory = useMemo(
    () => getStudentRecentHistory(selectedStudentId),
    [getStudentRecentHistory, selectedStudentId]
  );

  const lastSavedStudentHistory = useMemo(
    () => (lastSavedStudent ? getStudentRecentHistory(lastSavedStudent.id) : []),
    [getStudentRecentHistory, lastSavedStudent]
  );

  const duplicateCheck = useMemo(
    () =>
      findDuplicateTahfidzRecord(
        records,
        syncItems,
        {
          studentId: selectedStudentId,
          date,
          entryType,
          surahNumber,
          startVerse,
          endVerse,
        },
        undefined,
        academicYearId
      ),
    [records, syncItems, selectedStudentId, date, entryType, surahNumber, startVerse, endVerse, academicYearId]
  );

  const verseCount =
    selectedSurah &&
    Number.isInteger(startVerse) &&
    Number.isInteger(endVerse) &&
    startVerse >= 1 &&
    endVerse >= startVerse &&
    endVerse <= selectedSurah.totalVerses
      ? endVerse - startVerse + 1
      : 0;

  function handleSurahChange(nextNum: number) {
    const meta = getSurahMeta(nextNum);
    setSurahNumber(nextNum);
    setTargetId('');
    setStartVerse(1);
    setEndVerse(meta ? Math.min(meta.totalVerses, 10) : 1);
    setErrors((prev) => ({ ...prev, surahNumber: '', startVerse: '', endVerse: '' }));
  }

  function handleApplyTarget(tgt: TahfidzTarget) {
    setTargetId(tgt.id);
    setSurahNumber(tgt.surahNumber);
    setStartVerse(tgt.startVerse);
    setEndVerse(tgt.endVerse);
    setErrors((prev) => ({ ...prev, surahNumber: '', startVerse: '', endVerse: '' }));
  }

  function handleStepVerse(field: 'startVerse' | 'endVerse', delta: number) {
    const maxV = selectedSurah?.totalVerses || 286;
    if (field === 'startVerse') {
      const next = Math.max(1, Math.min(maxV, (startVerse || 1) + delta));
      setStartVerse(next);
      if (next > endVerse) {
        setEndVerse(next);
      }
      setErrors((prev) => ({ ...prev, startVerse: '', endVerse: '' }));
    } else {
      const next = Math.max(1, Math.min(maxV, (endVerse || 1) + delta));
      setEndVerse(next);
      setErrors((prev) => ({ ...prev, startVerse: '', endVerse: '' }));
    }
  }

  function handleToggleQuickNote(phrase: string) {
    setNotes((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return phrase;
      if (trimmed.includes(phrase)) {
        return trimmed
          .replace(phrase, '')
          .replace(/\s{2,}/g, ' ')
          .replace(/^[;,\s]+|[;,\s]+$/g, '');
      }
      const next = `${trimmed} ${phrase}`.trim();
      return next.slice(0, 600);
    });
  }

  function handleSelectStudentByStep(direction: -1 | 1) {
    if (rosterRows.length === 0) return;
    const idx = rosterRows.findIndex((r) => r.student.id === selectedStudentId);
    const nextIdx =
      idx === -1 ? 0 : (idx + direction + rosterRows.length) % rosterRows.length;
    setSelectedStudentId(rosterRows[nextIdx].student.id);
    setLastFeedback(null);
  }

  function handleStartInputFromRoster(student: Student) {
    setSelectedStudentId(student.id);
    setMode('individual');
    setErrors({});
    setLastFeedback(null);
    setConfirmDuplicate(false);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleSave(afterAction: 'next' | 'done') {
    if (!canEditAcademic || submittingRef.current) return;

    const payload: TahfidzRecordFormInput = {
      studentId: selectedStudentId,
      targetId,
      semester,
      date,
      entryType,
      surahNumber,
      startVerse,
      endVerse,
      fluencyScore: evaluation.scaledScores.fluencyScore,
      accuracyScore: evaluation.scaledScores.accuracyScore,
      tajwidScore: evaluation.scaledScores.tajwidScore,
      makhrajScore: evaluation.scaledScores.makhrajScore,
      adabScore: evaluation.scaledScores.adabScore,
      notes: notes.trim(),
      examinerName: (examinerName || defaultExaminerName || 'Guru PAI').trim(),
    };

    const check = validateTahfidzRecordForm(payload);
    if (!check.valid) {
      setErrors(check.errors);
      setLastFeedback({
        type: 'error',
        text: 'Periksa kembali input yang ditandai merah.',
      });
      return;
    }
    if (!selectedStudent || !activeClass) {
      setErrors({ studentId: 'Pilih kelas dan peserta didik terlebih dahulu.' });
      return;
    }
    if (duplicateCheck.isDuplicate && !confirmDuplicate) {
      setLastFeedback({
        type: 'warning',
        text:
          duplicateCheck.source === 'queue'
            ? 'Setoran serupa sudah ada di antrean Menunggu Sinkronisasi. Centang konfirmasi jika ingin tetap menyimpan.'
            : 'Setoran serupa sudah tercatat untuk siswa ini pada tanggal yang sama. Centang konfirmasi jika ingin tetap menyimpan.',
      });
      return;
    }

    submittingRef.current = true;
    setSavingAction(afterAction);
    setErrors({});
    setLastFeedback(null);

    try {
      const result = await onSaveRecord(payload, selectedStudent, activeClass);
      const savedName = selectedStudent.fullName;
      const savedSurah = selectedSurah?.nameLatin || `Surah ${surahNumber}`;
      const savedSurahLabel = `${savedSurah} (${startVerse}–${endVerse})`;

      setLastSavedStudent({
        id: selectedStudent.id,
        name: savedName,
        status: result.status,
        surahLabel: savedSurahLabel,
        entryType,
        date,
        score: evaluation.finalScore,
      });

      if (result.status === 'synced') {
        setLastFeedback({
          type: 'success',
          text: `Tersimpan ke server: ${savedName} · ${savedSurahLabel} · Nilai ${evaluation.finalScore}`,
        });
      } else {
        setLastFeedback({
          type: 'warning',
          text: `Menunggu Sinkronisasi (offline): ${savedName} · ${savedSurahLabel} · Nilai ${evaluation.finalScore}`,
        });
      }

      // Reset per-student note & duplicate toggle, keep class/surah/date/entryType!
      setNotes('');
      setConfirmDuplicate(false);

      if (afterAction === 'next') {
        const nextStudent = getNextStudentInRoster(rosterRows, selectedStudent.id);
        if (nextStudent) {
          setSelectedStudentId(nextStudent.id);
        }
        setLevels(DEFAULT_LEVELS);
      } else {
        setMode('class');
      }
    } catch (err) {
      setLastFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? `Gagal menyimpan: ${err.message}`
            : 'Gagal menyimpan setoran ke database.',
      });
    } finally {
      submittingRef.current = false;
      setSavingAction(null);
    }
  }

  function renderStatusBadge(status: DailyDepositStatus, pendingSync: boolean) {
    if (pendingSync) {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 whitespace-nowrap">
          <Clock className="h-3 w-3 shrink-0" />
          Menunggu Sinkronisasi
        </span>
      );
    }
    if (status === 'sudah_setor') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-toska-50 px-2 py-0.5 text-[11px] font-semibold text-toska-800 whitespace-nowrap">
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          Sudah Setor
        </span>
      );
    }
    if (status === 'perlu_bimbingan') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-[#c44536] whitespace-nowrap">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          Perlu Bimbingan
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 whitespace-nowrap">
        Belum Setor
      </span>
    );
  }

  return (
    <div ref={formTopRef} className="max-w-xl mx-auto space-y-4 pb-8">
      {/* Offline / Pending Sync Status Strip */}
      {(!isOnline || pendingTahfidzCount > 0) && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            {!isOnline ? (
              <WifiOff className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            ) : (
              <Clock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-semibold">
                {!isOnline
                  ? 'Mode Offline Aktif'
                  : `${pendingTahfidzCount} Setoran Menunggu Sinkronisasi`}
              </p>
              <p className="mt-0.5 text-amber-800">
                {!isOnline
                  ? 'Input tetap bisa disimpan sementara secara lokal dan akan berstatus Menunggu Sinkronisasi sampai koneksi kembali.'
                  : 'Antrean tersimpan aman di perangkat dan tidak akan dihapus sebelum server mengonfirmasi.'}
              </p>
            </div>
          </div>
          {isOnline && pendingTahfidzCount > 0 && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void onSyncNow()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Sinkronisasi...' : 'Sinkronkan'}
            </button>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {lastFeedback && (
        <div
          role={lastFeedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-2xl border px-4 py-3 text-sm font-medium flex items-start justify-between gap-2 ${
            lastFeedback.type === 'success'
              ? 'border-toska-200 bg-toska-50 text-toska-900'
              : lastFeedback.type === 'warning'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-red-200 bg-red-50 text-[#c44536]'
          }`}
        >
          <span>{lastFeedback.text}</span>
          <button
            type="button"
            onClick={() => setLastFeedback(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Mode Switcher (2 Big Buttons) */}
      <div
        role="tablist"
        aria-label="Mode input tahfidz"
        className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-200/80 p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'individual'}
          onClick={() => setMode('individual')}
          className={`flex items-center justify-center gap-2 min-h-[48px] rounded-xl text-sm font-semibold transition-all ${
            mode === 'individual'
              ? 'bg-toska-600 text-white shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <UserCheck className="h-4 w-4 shrink-0" />
          Input Individual
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'class'}
          onClick={() => setMode('class')}
          className={`flex items-center justify-center gap-2 min-h-[48px] rounded-xl text-sm font-semibold transition-all ${
            mode === 'class'
              ? 'bg-toska-600 text-white shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          Daftar Kelas
        </button>
      </div>

      {/* Shared Context Card (Class, Date, Entry Type) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
        <div>
          <label
            htmlFor="qi-class"
            className="block text-xs font-semibold text-slate-600 mb-1.5"
          >
            Kelas (tetap saat berpindah siswa)
          </label>
          <select
            id="qi-class"
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              setTargetId('');
              setLastFeedback(null);
            }}
            className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-medium text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
          >
            {classes.length === 0 && <option value="">Belum ada kelas</option>}
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="qi-date"
              className="block text-xs font-semibold text-slate-600 mb-1.5"
            >
              Tanggal (otomatis)
            </label>
            <input
              id="qi-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base tabular-nums text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none"
            />
            {errors.date && <p className="mt-1 text-xs text-[#c44536]">{errors.date}</p>}
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-600 mb-1.5">
              Jenis
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['setoran', 'Setoran'],
                  ['murajaah', 'Murajaah'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setEntryType(key)}
                  className={`min-h-[48px] rounded-xl border text-sm font-semibold transition-colors ${
                    entryType === key
                      ? 'border-toska-600 bg-toska-50 text-toska-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mini Daily Progress Strip */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-600">
            Sudah setor:{' '}
            <strong className="font-mono tabular-nums text-toska-700">
              {rosterSummary.sudahSetor + rosterSummary.perluBimbingan}
            </strong>
            /{rosterSummary.total}
          </span>
          <span className="text-slate-600">
            Belum:{' '}
            <strong className="font-mono tabular-nums text-slate-900">
              {rosterSummary.belumSetor}
            </strong>
          </span>
          {rosterSummary.perluBimbingan > 0 && (
            <span className="text-[#c44536] font-medium">
              Bimbingan:{' '}
              <strong className="font-mono tabular-nums">
                {rosterSummary.perluBimbingan}
              </strong>
            </span>
          )}
        </div>
      </section>

      {!canEditAcademic && (
        <div
          role="note"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          Mode baca saja: hanya akun Guru PAI atau Admin utama yang dapat menyimpan nilai setoran.
        </div>
      )}

      {mode === 'individual' ? (
        <div className="space-y-4">
          {/* Step 1: Student Selection (Dropdown) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="qi-student"
                className="text-sm font-bold text-slate-900"
              >
                1. Peserta Didik
              </label>
              {selectedStudentRow &&
                renderStatusBadge(
                  selectedStudentRow.status,
                  selectedStudentRow.pendingSync
                )}
            </div>

            <select
              id="qi-student"
              value={selectedStudentId}
              disabled={rosterRows.length === 0}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setLastFeedback(null);
              }}
              className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-base font-medium text-slate-900 focus:border-toska-600 focus:bg-white focus:outline-none disabled:opacity-60"
            >
              {rosterRows.length === 0 ? (
                <option value="">Belum ada peserta didik di kelas ini</option>
              ) : (
                rosterRows.map((row) => {
                  const statusLabel = row.pendingSync
                    ? 'Menunggu Sinkronisasi'
                    : row.status === 'sudah_setor'
                    ? 'Sudah Setor'
                    : row.status === 'perlu_bimbingan'
                    ? 'Perlu Bimbingan'
                    : 'Belum Setor';
                  return (
                    <option key={row.student.id} value={row.student.id}>
                      {row.student.fullName}
                      {row.student.nis ? ` (${row.student.nis})` : ''} — {statusLabel}
                    </option>
                  );
                })
              )}
            </select>

            {selectedStudent && (
              <div className="rounded-xl border border-toska-200 bg-toska-50/50 p-3 space-y-2.5">
                {selectedStudentRow?.latestRecord && (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-700">
                      Terakhir hari ini:{' '}
                      <strong>{selectedStudentRow.latestSurahLabel}</strong> (
                      {selectedStudentRow.latestScore})
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditExistingRecord(selectedStudentRow.latestRecord!)}
                      className="inline-flex items-center gap-1 font-semibold text-toska-800 hover:underline shrink-0"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={rosterRows.length <= 1}
                    onClick={() => handleSelectStudentByStep(-1)}
                    className="inline-flex items-center justify-center gap-1 min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={rosterRows.length <= 1}
                    onClick={() => handleSelectStudentByStep(1)}
                    className="inline-flex items-center justify-center gap-1 min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Berikutnya
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {errors.studentId && (
              <p className="text-xs text-[#c44536]">{errors.studentId}</p>
            )}
          </section>

          {/* Step 2: Surah & Verse Range */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">2. Surah &amp; Ayat</h2>
              {selectedSurah && (
                <span className="text-xs font-mono font-semibold text-toska-700 tabular-nums">
                  Maks. {selectedSurah.totalVerses} ayat
                </span>
              )}
            </div>

            {matchingTargets.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {matchingTargets.slice(0, 4).map((tgt) => (
                  <button
                    key={tgt.id}
                    type="button"
                    onClick={() => handleApplyTarget(tgt)}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                      targetId === tgt.id
                        ? 'border-toska-600 bg-toska-600 text-white'
                        : 'border-toska-200 bg-toska-50 text-toska-800 hover:bg-toska-100'
                    }`}
                  >
                    Target: {tgt.surahName} {tgt.startVerse}–{tgt.endVerse}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <input
                type="search"
                value={surahSearch}
                onChange={(e) => setSurahSearch(e.target.value)}
                placeholder="Cari cepat surah (contoh: An-Naba, 112, juz 30)..."
                aria-label="Cari surah"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm focus:border-toska-600 focus:bg-white focus:outline-none"
              />
              <select
                id="qi-surah"
                aria-label="Pilih surah"
                value={surahNumber}
                onChange={(e) => handleSurahChange(Number(e.target.value))}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 text-base font-medium text-slate-900 focus:border-toska-600 focus:outline-none"
              >
                {filteredSurahs.length === 0 ? (
                  <option value={surahNumber}>
                    {selectedSurah
                      ? `${selectedSurah.surahNumber}. ${selectedSurah.nameLatin} (${selectedSurah.totalVerses} ayat)`
                      : 'Surah tidak ditemukan'}
                  </option>
                ) : (
                  filteredSurahs.map((s) => (
                    <option key={s.surahNumber} value={s.surahNumber}>
                      {s.surahNumber}. {s.nameLatin} ({s.totalVerses} ayat)
                    </option>
                  ))
                )}
              </select>
              {errors.surahNumber && (
                <p className="text-xs text-[#c44536]">{errors.surahNumber}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="qi-start-verse"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Ayat Awal
                </label>
                <div className="flex items-stretch rounded-xl border border-slate-200 overflow-hidden bg-white">
                  <button
                    type="button"
                    aria-label="Kurangi ayat awal"
                    onClick={() => handleStepVerse('startVerse', -1)}
                    className="min-h-[48px] w-11 flex items-center justify-center bg-slate-50 text-slate-700 hover:bg-slate-100 active:bg-slate-200 border-r border-slate-200"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    id="qi-start-verse"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={selectedSurah?.totalVerses || 286}
                    value={startVerse}
                    onChange={(e) => {
                      setStartVerse(Number(e.target.value) || 0);
                      setErrors((prev) => ({ ...prev, startVerse: '', endVerse: '' }));
                    }}
                    className="w-full min-h-[48px] text-center text-lg font-mono font-bold tabular-nums text-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Tambah ayat awal"
                    onClick={() => handleStepVerse('startVerse', 1)}
                    className="min-h-[48px] w-11 flex items-center justify-center bg-slate-50 text-slate-700 hover:bg-slate-100 active:bg-slate-200 border-l border-slate-200"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                {errors.startVerse && (
                  <p className="mt-1 text-xs text-[#c44536]">{errors.startVerse}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="qi-end-verse"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Ayat Akhir
                </label>
                <div className="flex items-stretch rounded-xl border border-slate-200 overflow-hidden bg-white">
                  <button
                    type="button"
                    aria-label="Kurangi ayat akhir"
                    onClick={() => handleStepVerse('endVerse', -1)}
                    className="min-h-[48px] w-11 flex items-center justify-center bg-slate-50 text-slate-700 hover:bg-slate-100 active:bg-slate-200 border-r border-slate-200"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    id="qi-end-verse"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={selectedSurah?.totalVerses || 286}
                    value={endVerse}
                    onChange={(e) => {
                      setEndVerse(Number(e.target.value) || 0);
                      setErrors((prev) => ({ ...prev, startVerse: '', endVerse: '' }));
                    }}
                    className="w-full min-h-[48px] text-center text-lg font-mono font-bold tabular-nums text-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Tambah ayat akhir"
                    onClick={() => handleStepVerse('endVerse', 1)}
                    className="min-h-[48px] w-11 flex items-center justify-center bg-slate-50 text-slate-700 hover:bg-slate-100 active:bg-slate-200 border-l border-slate-200"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                {errors.endVerse && (
                  <p className="mt-1 text-xs text-[#c44536]">{errors.endVerse}</p>
                )}
              </div>
            </div>

            {verseCount > 0 ? (
              <p className="text-xs text-slate-600 tabular-nums">
                Total rentang: <strong className="text-toska-700">{verseCount} ayat</strong>{' '}
                ({selectedSurah?.nameLatin} : {startVerse}
                {endVerse !== startVerse ? `–${endVerse}` : ''})
              </p>
            ) : (
              selectedSurah && (
                <p className="text-xs font-medium text-[#c44536]">
                  Rentang ayat tidak valid. Ayat awal harus 1–{selectedSurah.totalVerses} dan tidak boleh lebih besar dari ayat akhir.
                </p>
              )
            )}
          </section>

          {/* Step 3: 5-Component Scoring with Big 1-4 Buttons */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 shadow-sm">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                3. Penilaian 5 Komponen (Skor 1–4)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                4 Sangat Baik · 3 Baik · 2 Perlu Bimbingan · 1 Pendampingan Intensif
              </p>
            </div>

            <div className="space-y-3">
              {RUBRIC_COMPONENTS.map((comp) => {
                const activeVal = levels[comp.key];
                const activeMeta = TAHFIDZ_RUBRIC_LEVELS.find((l) => l.value === activeVal);
                return (
                  <div
                    key={comp.key}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{comp.label}</p>
                        <p className="text-[11px] text-slate-500">{comp.hint}</p>
                      </div>
                      <span className="text-xs font-semibold text-toska-700 tabular-nums whitespace-nowrap">
                        {activeVal}/4 · {activeMeta?.shortLabel}
                      </span>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label={`Skor ${comp.label}`}
                      className="grid grid-cols-4 gap-2"
                    >
                      {TAHFIDZ_RUBRIC_LEVELS.map((opt) => {
                        const selected = activeVal === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            aria-label={`${comp.label} ${opt.value} ${opt.label}`}
                            onClick={() =>
                              setLevels((prev) => ({
                                ...prev,
                                [comp.key]: opt.value,
                              }))
                            }
                            className={`min-h-[60px] rounded-xl border px-1 py-2 flex flex-col items-center justify-center transition-all active:scale-[0.97] ${levelButtonStyles(
                              opt.value,
                              selected
                            )}`}
                          >
                            <span className="text-lg font-bold font-mono leading-none">
                              {opt.value}
                            </span>
                            <span
                              className={`mt-1 text-[10px] font-semibold leading-tight text-center ${
                                selected ? 'text-white/95' : 'text-slate-500'
                              }`}
                            >
                              {opt.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live Automatic Score Breakdown */}
            <div className="rounded-xl border border-toska-200 bg-toska-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-toska-900">Nilai Akhir Otomatis</p>
                  <p className="text-[11px] font-mono tabular-nums text-toska-800 mt-0.5">
                    ({evaluation.totalRawScore} / {evaluation.maxRawScore}) × 100 ={' '}
                    {evaluation.finalScore}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 leading-none">
                    {evaluation.finalScore}
                  </p>
                  <p
                    className={`mt-1 text-xs font-semibold ${
                      evaluation.status === 'lulus' ? 'text-toska-700' : 'text-[#c44536]'
                    }`}
                  >
                    {evaluation.status === 'lulus' ? 'Sudah Setor (Lulus)' : 'Perlu Bimbingan'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-toska-200/70 text-center">
                {RUBRIC_COMPONENTS.map((comp) => (
                  <div key={comp.key} className="rounded-lg bg-white/80 py-1.5 px-1">
                    <p className="text-[10px] font-medium text-slate-500">{comp.shortLabel}</p>
                    <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      {levels[comp.key]}
                    </p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-600 text-center">
                Predikat: <strong>{TAHFIDZ_PREDICATE_LABELS[evaluation.predicate]}</strong> (batas lulus{' '}
                {TAHFIDZ_PASSING_SCORE})
              </p>
            </div>
          </section>

          {/* Step 4: Quick Notes & Optional Manual Notes */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">4. Catatan Cepat (Opsional)</h2>
            <div className="flex flex-wrap gap-2">
              {TAHFIDZ_QUICK_NOTES.map((phrase) => {
                const active = notes.includes(phrase);
                return (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => handleToggleQuickNote(phrase)}
                    className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-medium text-left transition-colors ${
                      active
                        ? 'border-toska-600 bg-toska-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {phrase}
                  </button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor="qi-notes"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Catatan Manual
              </label>
              <textarea
                id="qi-notes"
                rows={2}
                maxLength={600}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tambahkan catatan khusus jika diperlukan..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-toska-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="qi-examiner"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Penyimak
              </label>
              <input
                id="qi-examiner"
                type="text"
                value={examinerName}
                onChange={(e) => setExaminerName(e.target.value)}
                placeholder="Nama guru PAI / penyimak"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm focus:border-toska-600 focus:bg-white focus:outline-none"
              />
              {errors.examinerName && (
                <p className="mt-1 text-xs text-[#c44536]">{errors.examinerName}</p>
              )}
            </div>
          </section>

          {/* Duplicate Prevention Alert */}
          {duplicateCheck.isDuplicate && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2.5 text-xs text-amber-900"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Potensi Data Ganda Terdeteksi</p>
                  <p className="mt-0.5">
                    {duplicateCheck.source === 'queue'
                      ? 'Siswa ini sudah memiliki setoran dengan surah dan ayat yang sama di antrean Menunggu Sinkronisasi.'
                      : 'Siswa ini sudah tercatat menyetor surah dan rentang ayat yang sama pada tanggal ini.'}
                  </p>
                </div>
              </div>
              <label className="flex items-center gap-2.5 min-h-[40px] cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={confirmDuplicate}
                  onChange={(e) => setConfirmDuplicate(e.target.checked)}
                  className="h-5 w-5 rounded border-amber-400 text-toska-600 focus:ring-toska-600"
                />
                Saya yakin ingin tetap menyimpan sebagai setoran baru
              </label>
            </div>
          )}

          {/* Action Buttons (Large, One-Handed Thumb Friendly) */}
          <div className="sticky bottom-3 z-10 rounded-2xl border border-slate-200 bg-white/95 backdrop-blur p-3 shadow-lg space-y-2">
            <button
              type="button"
              disabled={!canEditAcademic || savingAction !== null}
              onClick={() => void handleSave('next')}
              className="w-full min-h-[54px] rounded-xl bg-toska-600 px-4 text-sm font-bold text-white hover:bg-toska-700 active:scale-[0.99] disabled:opacity-60 flex items-center justify-center gap-2 transition-all"
            >
              {savingAction === 'next' ? (
                isOnline ? (
                  'Menyimpan ke Server...'
                ) : (
                  'Menyimpan ke Antrean Offline...'
                )
              ) : (
                <>
                  SIMPAN &amp; BERIKUTNYA
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!canEditAcademic || savingAction !== null}
              onClick={() => void handleSave('done')}
              className="w-full min-h-[48px] rounded-xl border border-toska-600 bg-white px-4 text-sm font-bold text-toska-700 hover:bg-toska-50 active:scale-[0.99] disabled:opacity-60 transition-all"
            >
              {savingAction === 'done'
                ? isOnline
                  ? 'Menyimpan ke Server...'
                  : 'Menyimpan ke Antrean Offline...'
                : 'SIMPAN & SELESAI'}
            </button>
          </div>

          {/* Box Konfirmasi & Riwayat Setoran Terakhir yang Baru Disimpan */}
          {lastSavedStudent && (
            <section
              aria-label={`Riwayat setoran tersimpan ${lastSavedStudent.name}`}
              className={`rounded-2xl border p-4 space-y-3 shadow-sm ${
                lastSavedStudent.status === 'synced'
                  ? 'border-toska-300 bg-toska-50/70'
                  : 'border-amber-300 bg-amber-50/70'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  {lastSavedStudent.status === 'synced' ? (
                    <CheckCircle2 className="h-5 w-5 text-toska-700 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      Riwayat Setoran: {lastSavedStudent.name}
                    </p>
                    <p className="text-xs text-slate-700 mt-0.5">
                      Terakhir dicatat: <strong>{lastSavedStudent.surahLabel}</strong> ·{' '}
                      {lastSavedStudent.entryType === 'setoran' ? 'Setoran Baru' : 'Murajaah'} · Nilai{' '}
                      <strong className="font-mono tabular-nums">{lastSavedStudent.score}</strong>
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                    lastSavedStudent.status === 'synced'
                      ? 'bg-toska-600 text-white'
                      : 'bg-amber-600 text-white'
                  }`}
                >
                  {lastSavedStudent.status === 'synced' ? 'Sudah Tersimpan' : 'Antrean Offline'}
                </span>
              </div>

              {lastSavedStudentHistory.length > 0 && (
                <div className="divide-y divide-slate-200/80 rounded-xl border border-white/80 bg-white overflow-hidden">
                  {lastSavedStudentHistory.map((row) => (
                    <div
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {row.surahLabel}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {row.date ? formatIndonesianDate(row.date) : '—'} ·{' '}
                          {row.entryType === 'setoran' ? 'Setoran Baru' : 'Murajaah'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold tabular-nums text-slate-900">
                          Nilai {row.score}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            row.pendingSync
                              ? 'bg-amber-100 text-amber-800'
                              : row.status === 'lulus'
                                ? 'bg-toska-100 text-toska-800'
                                : 'bg-red-100 text-[#c44536]'
                          }`}
                        >
                          {row.pendingSync
                            ? 'Antrean Offline'
                            : row.status === 'lulus'
                              ? 'Tersimpan · Lulus'
                              : 'Tersimpan · Ulang'}
                        </span>
                        {canEditAcademic && row.record && (
                          <button
                            type="button"
                            onClick={() => onEditExistingRecord(row.record!)}
                            aria-label={`Edit setoran ${lastSavedStudent.name} ${row.surahLabel}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-toska-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Riwayat Setoran Siswa yang Sedang Dipilih (bila berbeda dengan yang baru disimpan) */}
          {selectedStudent && selectedStudent.id !== lastSavedStudent?.id && (
            <section
              aria-label={`Riwayat setoran ${selectedStudent.fullName}`}
              className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <History className="h-4 w-4 text-toska-600 shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    Riwayat Setoran: {selectedStudent.fullName}
                  </h3>
                </div>
                <span className="text-[11px] font-medium text-slate-500 shrink-0">
                  {currentStudentHistory.length} catatan terakhir
                </span>
              </div>

              {currentStudentHistory.length === 0 ? (
                <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                  Belum ada catatan setoran atau murajaah untuk siswa ini pada tahun ajaran aktif.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                  {currentStudentHistory.map((row) => (
                    <div
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {row.surahLabel}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {row.date ? formatIndonesianDate(row.date) : '—'} ·{' '}
                          {row.entryType === 'setoran' ? 'Setoran Baru' : 'Murajaah'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold tabular-nums text-slate-900">
                          Nilai {row.score}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            row.pendingSync
                              ? 'bg-amber-100 text-amber-800'
                              : row.status === 'lulus'
                                ? 'bg-toska-100 text-toska-800'
                                : 'bg-red-100 text-[#c44536]'
                          }`}
                        >
                          {row.pendingSync
                            ? 'Antrean Offline'
                            : row.status === 'lulus'
                              ? 'Tersimpan · Lulus'
                              : 'Tersimpan · Ulang'}
                        </span>
                        {canEditAcademic && row.record && (
                          <button
                            type="button"
                            onClick={() => onEditExistingRecord(row.record!)}
                            aria-label={`Edit setoran ${selectedStudent.fullName} ${row.surahLabel}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-toska-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      ) : (
        /* Mode 2: Daftar Kelas */
        <div className="space-y-4">
          {lastSavedStudent && (
            <section
              aria-label={`Konfirmasi setoran terakhir ${lastSavedStudent.name}`}
              className={`rounded-2xl border p-4 space-y-2.5 shadow-sm ${
                lastSavedStudent.status === 'synced'
                  ? 'border-toska-300 bg-toska-50/70'
                  : 'border-amber-300 bg-amber-50/70'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {lastSavedStudent.status === 'synced' ? (
                    <CheckCircle2 className="h-5 w-5 text-toska-700 shrink-0" />
                  ) : (
                    <Clock className="h-5 w-5 text-amber-700 shrink-0" />
                  )}
                  <p className="text-sm font-bold text-slate-900 truncate">
                    Riwayat Setoran Tersimpan: {lastSavedStudent.name}
                  </p>
                </div>
                <span
                  className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold ${
                    lastSavedStudent.status === 'synced'
                      ? 'bg-toska-600 text-white'
                      : 'bg-amber-600 text-white'
                  }`}
                >
                  {lastSavedStudent.status === 'synced' ? 'Sudah Tersimpan' : 'Antrean Offline'}
                </span>
              </div>
              {lastSavedStudentHistory.length > 0 && (
                <div className="divide-y divide-slate-200/80 rounded-xl border border-white/80 bg-white overflow-hidden">
                  {lastSavedStudentHistory.slice(0, 3).map((row) => (
                    <div
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-slate-900 truncate">
                        {row.surahLabel} ·{' '}
                        <span className="font-normal text-slate-500">
                          {row.date ? formatIndonesianDate(row.date) : '—'}
                        </span>
                      </span>
                      <span className="font-mono font-bold tabular-nums text-toska-800 shrink-0">
                        Nilai {row.score}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          {/* Summary Strip */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center">
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                {rosterSummary.total}
              </p>
              <p className="text-xs font-medium text-slate-500 mt-0.5">Total Siswa</p>
            </div>
            <div className="rounded-2xl border border-toska-200 bg-toska-50/70 p-3.5 text-center">
              <p className="text-2xl font-bold font-mono tabular-nums text-toska-800">
                {rosterSummary.sudahSetor}
              </p>
              <p className="text-xs font-medium text-toska-800 mt-0.5">Sudah Setor</p>
            </div>
            <div className="rounded-2xl border border-red-200 bg-red-50/70 p-3.5 text-center">
              <p className="text-2xl font-bold font-mono tabular-nums text-[#c44536]">
                {rosterSummary.perluBimbingan}
              </p>
              <p className="text-xs font-medium text-[#c44536] mt-0.5">Perlu Bimbingan</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-center">
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-700">
                {rosterSummary.belumSetor}
              </p>
              <p className="text-xs font-medium text-slate-600 mt-0.5">Belum Setor</p>
            </div>
          </section>

          {/* Search & Status Filter */}
          <section className="space-y-2.5">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                placeholder="Cari siswa di kelas ini..."
                aria-label="Cari siswa dalam daftar kelas"
                className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-base focus:border-toska-600 focus:outline-none"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  ['all', `Semua (${rosterSummary.total})`],
                  ['belum_setor', `Belum (${rosterSummary.belumSetor})`],
                  ['sudah_setor', `Sudah (${rosterSummary.sudahSetor})`],
                  ['perlu_bimbingan', `Bimbingan (${rosterSummary.perluBimbingan})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRosterFilter(key)}
                  className={`min-h-[40px] rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    rosterFilter === key
                      ? 'bg-toska-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Student List Cards */}
          {filteredRosterRows.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              {classStudents.length === 0
                ? 'Belum ada peserta didik aktif di kelas ini.'
                : 'Tidak ada siswa sesuai filter.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredRosterRows.map((row) => (
                <div
                  key={row.student.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col gap-3 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base font-bold text-slate-900 truncate">
                        {row.student.fullName}
                      </p>
                      <p className="text-xs font-mono text-slate-500">
                        {row.student.nis ? `NIS ${row.student.nis}` : activeClass?.name}
                      </p>
                    </div>
                    {renderStatusBadge(row.status, row.pendingSync)}
                  </div>

                  {row.latestSurahLabel && (
                    <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700 flex items-center justify-between gap-2">
                      <span className="truncate">{row.latestSurahLabel}</span>
                      <span className="font-mono font-bold tabular-nums text-slate-900 shrink-0">
                        Nilai {row.latestScore}
                      </span>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!canEditAcademic}
                      onClick={() => handleStartInputFromRoster(row.student)}
                      className={`flex-1 min-h-[48px] rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 ${
                        row.status === 'belum_setor'
                          ? 'bg-toska-600 text-white hover:bg-toska-700'
                          : 'border border-toska-600 bg-white text-toska-700 hover:bg-toska-50'
                      }`}
                    >
                      Input Nilai
                    </button>

                    {canEditAcademic && row.latestRecord && (
                      <button
                        type="button"
                        onClick={() => onEditExistingRecord(row.latestRecord!)}
                        className="min-h-[48px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                      >
                        <Pencil className="h-4 w-4" />
                        Edit
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenHistory}
            className="w-full min-h-[48px] rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Lihat Riwayat Setoran &amp; Murajaah
          </button>
        </div>
      )}
    </div>
  );
}
