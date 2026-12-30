import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Save,
  Search,
  User,
  Users,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import {
  MUTABAAH_CATEGORY_LABELS,
  MUTABAAH_CODE_META,
  MUTABAAH_LOCATION_LABELS,
  MUTABAAH_SOURCE_LABELS,
  computeMutabaahCounts,
  findDuplicateMutabaahRecord,
  makeMutabaahRecordId,
} from '../../utils/mutabaahUtils';
import { formatIndonesianDate } from '../../utils/syncLogic';
import type {
  ClassRoom,
  MutabaahAchievementCode,
  MutabaahIndicator,
  MutabaahLocation,
  MutabaahObservationSource,
  MutabaahRecord,
  MutabaahRecordFormInput,
  OfflineQueueItem,
  SemesterType,
  Student,
} from '../../types';

type InputMode = 'individual' | 'class';

interface DraftEntry {
  achievementCode: MutabaahAchievementCode | null;
  location?: MutabaahLocation;
  notes: string;
  changeReason: string;
}

interface MutabaahDailyInputTabProps {
  academicYearId: string;
  semester: SemesterType;
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  syncItems: OfflineQueueItem[];
  isOnline: boolean;
  canWrite: boolean;
  onSaveEntries: (
    entries: Array<{
      input: MutabaahRecordFormInput;
      student: Student;
      classRoom: ClassRoom;
      indicator: MutabaahIndicator;
      existingRecord?: MutabaahRecord;
    }>
  ) => Promise<{ savedServer: number; queuedOffline: number; failed: number }>;
  onGoToIndicators: () => void;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function MutabaahDailyInputTab({
  academicYearId,
  semester,
  classes,
  students,
  indicators,
  records,
  syncItems,
  isOnline,
  canWrite,
  onSaveEntries,
  onGoToIndicators,
}: MutabaahDailyInputTabProps) {
  const [mode, setMode] = useState<InputMode>('individual');
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [date, setDate] = useState(getTodayIso());
  const [location, setLocation] = useState<MutabaahLocation>('sekolah');
  const [source, setSource] = useState<MutabaahObservationSource>('guru_pai');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedIndicatorId, setSelectedIndicatorId] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DraftEntry>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!classes.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(classes[0]?.id || '');
    }
  }, [classes, selectedClassId]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  );

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.currentClassId === selectedClassId && s.status === 'active')
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students, selectedClassId]
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter((s) =>
      `${s.fullName} ${s.nis} ${s.nisn}`.toLowerCase().includes(q)
    );
  }, [classStudents, studentSearch]);

  useEffect(() => {
    if (filteredStudents.length > 0 && !filteredStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(filteredStudents[0].id);
    } else if (filteredStudents.length === 0 && selectedStudentId !== '') {
      setSelectedStudentId('');
    }
  }, [filteredStudents, selectedStudentId]);

  const phaseIndicators = useMemo(() => {
    if (!activeClass) return [];
    return indicators
      .filter((i) => i.isActive && i.phase === activeClass.phase)
      .sort((a, b) => a.orderIndex - b.orderIndex || a.label.localeCompare(b.label));
  }, [indicators, activeClass]);

  useEffect(() => {
    if (!phaseIndicators.some((i) => i.id === selectedIndicatorId)) {
      setSelectedIndicatorId(phaseIndicators[0]?.id || '');
    }
  }, [phaseIndicators, selectedIndicatorId]);

  const selectedStudent = useMemo(
    () => classStudents.find((s) => s.id === selectedStudentId) || null,
    [classStudents, selectedStudentId]
  );

  const selectedIndicator = useMemo(
    () => phaseIndicators.find((i) => i.id === selectedIndicatorId) || null,
    [phaseIndicators, selectedIndicatorId]
  );

  // Map queued offline items by deterministic documentId for honest pending badge
  const queuedDocMap = useMemo(() => {
    const map = new Map<string, OfflineQueueItem>();
    for (const item of syncItems) {
      if (item.entityType === 'mutabaahRecord' && item.status !== 'synced') {
        map.set(item.documentId, item);
      }
    }
    return map;
  }, [syncItems]);

  // Clear local drafts whenever context changes so stale edits never leak across dates/sources
  useEffect(() => {
    setDrafts({});
  }, [mode, selectedClassId, selectedStudentId, selectedIndicatorId, date, source]);

  function getQueuedInput(studentId: string, indicatorId: string): MutabaahRecordFormInput | undefined {
    const detId = makeMutabaahRecordId(academicYearId, studentId, indicatorId, date, source);
    const queued = queuedDocMap.get(detId);
    const raw = queued?.payload?.input;
    if (!raw || typeof raw !== 'object') return undefined;
    return raw as MutabaahRecordFormInput;
  }

  function getExistingRecord(studentId: string, indicatorId: string): MutabaahRecord | undefined {
    return findDuplicateMutabaahRecord(records, {
      academicYearId,
      studentId,
      indicatorId,
      date,
      observationSource: source,
    });
  }

  function getEffectiveDraft(studentId: string, indicatorId: string): DraftEntry {
    const key = `${studentId}|${indicatorId}`;
    if (drafts[key]) return drafts[key];
    const queuedInput = getQueuedInput(studentId, indicatorId);
    if (queuedInput) {
      return {
        achievementCode: queuedInput.achievementCode,
        location: queuedInput.location,
        notes: queuedInput.notes || '',
        changeReason: queuedInput.changeReason || '',
      };
    }
    const existing = getExistingRecord(studentId, indicatorId);
    if (existing) {
      return {
        achievementCode: existing.achievementCode,
        location: existing.location,
        notes: existing.notes || '',
        changeReason: '',
      };
    }
    return {
      achievementCode: null,
      location,
      notes: '',
      changeReason: '',
    };
  }

  function updateDraft(
    studentId: string,
    indicatorId: string,
    patch: Partial<DraftEntry>
  ) {
    const key = `${studentId}|${indicatorId}`;
    const base = getEffectiveDraft(studentId, indicatorId);
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...base, ...patch },
    }));
  }

  const changedEntries = useMemo(() => {
    if (!activeClass) return [];
    const out: Array<{
      input: MutabaahRecordFormInput;
      student: Student;
      classRoom: ClassRoom;
      indicator: MutabaahIndicator;
      existingRecord?: MutabaahRecord;
    }> = [];

    for (const [key, draft] of Object.entries(drafts)) {
      if (!draft.achievementCode) continue;
      const [studentId, indicatorId] = key.split('|');
      const stu = classStudents.find((s) => s.id === studentId);
      const ind = phaseIndicators.find((i) => i.id === indicatorId);
      if (!stu || !ind) continue;
      const existing = getExistingRecord(studentId, indicatorId);
      const queuedInput = getQueuedInput(studentId, indicatorId);
      const targetLocation = draft.location || existing?.location || queuedInput?.location || location;
      const isSameAsQueued =
        queuedInput &&
        queuedInput.achievementCode === draft.achievementCode &&
        (queuedInput.notes || '').trim() === draft.notes.trim() &&
        queuedInput.location === targetLocation;
      const isSameAsExisting =
        !queuedInput &&
        existing &&
        existing.achievementCode === draft.achievementCode &&
        existing.notes.trim() === draft.notes.trim() &&
        existing.location === targetLocation;
      if (isSameAsQueued || isSameAsExisting) continue;

      out.push({
        input: {
          semester,
          classId: activeClass.id,
          studentId: stu.id,
          date,
          indicatorId: ind.id,
          location: targetLocation,
          achievementCode: draft.achievementCode,
          observationSource: source,
          notes: draft.notes,
          changeReason: draft.changeReason,
        },
        student: stu,
        classRoom: activeClass,
        indicator: ind,
        existingRecord: existing,
      });
    }
    return out;
  }, [drafts, activeClass, classStudents, phaseIndicators, semester, date, location, source, records, academicYearId, queuedDocMap]);

  const currentContextSummary = useMemo(() => {
    if (mode === 'individual' && selectedStudent) {
      const relevant = records.filter(
        (r) =>
          r.studentId === selectedStudent.id &&
          r.date === date &&
          r.observationSource === source
      );
      return computeMutabaahCounts(relevant, phaseIndicators.length);
    }
    if (mode === 'class' && selectedIndicator) {
      const relevant = records.filter(
        (r) =>
          r.classId === selectedClassId &&
          r.indicatorId === selectedIndicator.id &&
          r.date === date &&
          r.observationSource === source
      );
      return computeMutabaahCounts(relevant, classStudents.length);
    }
    return computeMutabaahCounts([], 0);
  }, [mode, selectedStudent, selectedIndicator, records, date, source, phaseIndicators.length, selectedClassId, classStudents.length]);

  async function handleSave(advanceNext = false) {
    if (!canWrite || saving || changedEntries.length === 0) {
      if (advanceNext && mode === 'individual') goAdjacentStudent(1);
      return;
    }
    setSaving(true);
    try {
      const result = await onSaveEntries(changedEntries);
      if (result.failed === 0) {
        setDrafts({});
        if (advanceNext && mode === 'individual') {
          goAdjacentStudent(1);
        }
      }
    } finally {
      setSaving(false);
    }
  }

  function goAdjacentStudent(delta: -1 | 1) {
    if (filteredStudents.length === 0) return;
    const idx = filteredStudents.findIndex((s) => s.id === selectedStudentId);
    const nextIdx = idx === -1 ? 0 : (idx + delta + filteredStudents.length) % filteredStudents.length;
    setSelectedStudentId(filteredStudents[nextIdx].id);
  }

  function renderCodeButtons(
    studentId: string,
    indicatorId: string,
    draft: DraftEntry,
    compact = false
  ) {
    const codes: MutabaahAchievementCode[] = ['M', 'B', 'BELUM'];
    return (
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pilih kode capaian">
        {codes.map((code) => {
          const meta = MUTABAAH_CODE_META[code];
          const selected = draft.achievementCode === code;
          const activeClasses =
            code === 'M'
              ? 'border-toska-600 bg-toska-600 text-white shadow-sm'
              : code === 'B'
                ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                : 'border-slate-700 bg-slate-700 text-white shadow-sm';
          const idleClasses =
            code === 'M'
              ? 'border-slate-200 bg-white text-toska-700 hover:bg-toska-50 hover:border-toska-300'
              : code === 'B'
                ? 'border-slate-200 bg-white text-[#b45309] hover:bg-amber-50 hover:border-amber-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100';

          return (
            <button
              key={code}
              type="button"
              disabled={!canWrite || saving}
              aria-pressed={selected}
              onClick={() => updateDraft(studentId, indicatorId, { achievementCode: code })}
              className={`rounded-xl border font-semibold transition-all active:scale-[0.98] disabled:opacity-50 ${
                compact ? 'px-2 py-2.5 text-sm min-h-[46px]' : 'px-3 py-3 text-base min-h-[54px]'
              } ${selected ? activeClasses : idleClasses}`}
            >
              <span className="block font-bold leading-none">{meta.symbol}</span>
              <span className="mt-1 block text-[11px] font-medium leading-none opacity-95">
                {meta.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  if (classes.length === 0) {
    return (
      <EmptyState
        icon={<Users className="h-5 w-5" />}
        title="Belum ada kelas aktif"
        description="Tambahkan rombongan belajar kelas I–VI terlebih dahulu pada menu Peserta Didik."
      />
    );
  }

  if (phaseIndicators.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Pilih kelas"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · Fase {c.phase}
              </option>
            ))}
          </select>
        </div>
        <EmptyState
          icon={<User className="h-5 w-5" />}
          title={`Belum ada indikator aktif untuk Fase ${activeClass?.phase || 'A'}`}
          description="Aktifkan atau muat indikator pembiasaan pada menu Pengaturan Indikator sebelum mengisi Mutaba'ah harian."
          actionLabel="Buka Pengaturan Indikator"
          onAction={onGoToIndicators}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20 sm:pb-4">
      {/* Mode Switcher & Connection notice */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setMode('individual')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              mode === 'individual'
                ? 'bg-white text-toska-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Per Peserta Didik
          </button>
          <button
            type="button"
            onClick={() => setMode('class')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              mode === 'class'
                ? 'bg-white text-toska-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Daftar Kelas Cepat
          </button>
        </div>

        <p className="text-xs text-slate-500">
          {isOnline ? (
            <span className="font-medium text-toska-700">Online · tersimpan ke server</span>
          ) : (
            <span className="inline-flex items-center gap-1 font-medium text-[#b45309]">
              <CloudOff className="h-3.5 w-3.5" />
              Offline · masuk antrean lokal
            </span>
          )}
        </p>
      </div>

      {/* Shared Context Bar (mobile-first single column on narrow phones) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5">
        <div>
          <label htmlFor="mut-class" className="block text-[11px] font-semibold text-slate-600 mb-1">
            Kelas
          </label>
          <select
            id="mut-class"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (Fase {c.phase})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="mut-date" className="block text-[11px] font-semibold text-slate-600 mb-1">
            Tanggal
          </label>
          <input
            id="mut-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="mut-location" className="block text-[11px] font-semibold text-slate-600 mb-1">
            Lokasi
          </label>
          <select
            id="mut-location"
            value={location}
            onChange={(e) => setLocation(e.target.value as MutabaahLocation)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
          >
            {Object.entries(MUTABAAH_LOCATION_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="mut-source" className="block text-[11px] font-semibold text-slate-600 mb-1">
            Sumber Pengamatan
          </label>
          <select
            id="mut-source"
            value={source}
            onChange={(e) => setSource(e.target.value as MutabaahObservationSource)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
          >
            {Object.entries(MUTABAAH_SOURCE_LABELS)
              .filter(([k]) => k !== 'PORTAL_ORANG_TUA')
              .map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Live summary strip distinguishing unmonitored vs BELUM */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 tabular-nums">
        <span>
          {formatIndonesianDate(date)} ·{' '}
          <strong className="text-toska-700">M: {currentContextSummary.mandiri}</strong> ·{' '}
          <strong className="text-[#b45309]">B: {currentContextSummary.bimbingan}</strong> ·{' '}
          <strong className="text-slate-700">–: {currentContextSummary.belum}</strong> ·{' '}
          <span className="text-slate-500">
            Belum dipantau: {currentContextSummary.unmonitored}
          </span>
        </span>
        {changedEntries.length > 0 && (
          <span className="font-semibold text-toska-700">
            {changedEntries.length} perubahan belum disimpan
          </span>
        )}
      </div>

      {/* Legend note */}
      <p className="text-xs text-slate-500">
        <strong>M</strong> = Mandiri tanpa diingatkan · <strong>B</strong> = Dengan bimbingan/diingatkan ·{' '}
        <strong>–</strong> = Belum terlaksana. Guru tidak wajib mengisi semua indikator setiap hari.
      </p>

      {/* Selector for Individual or Class Mode */}
      {mode === 'individual' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <label htmlFor="mut-stu-search" className="sr-only">
                  Cari peserta didik
                </label>
                <input
                  id="mut-stu-search"
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Cari nama atau NIS peserta didik..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-1">
                <button
                  type="button"
                  onClick={() => goAdjacentStudent(-1)}
                  aria-label="Peserta didik sebelumnya"
                  className="rounded-lg border border-slate-200 bg-white min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:bg-slate-50 shrink-0"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <select
                  aria-label="Pilih peserta didik"
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-toska-600 focus:outline-none"
                >
                  {filteredStudents.length === 0 ? (
                    <option value="">Tidak ada siswa sesuai pencarian</option>
                  ) : (
                    filteredStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} {s.nis ? `(${s.nis})` : ''}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => goAdjacentStudent(1)}
                  aria-label="Peserta didik berikutnya"
                  className="rounded-lg border border-slate-200 bg-white min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:bg-slate-50 shrink-0"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {!selectedStudent ? (
            <EmptyState
              icon={<User className="h-5 w-5" />}
              title={
                classStudents.length === 0
                  ? 'Belum ada peserta didik aktif di kelas ini'
                  : 'Peserta didik tidak ditemukan'
              }
              description={
                classStudents.length === 0
                  ? 'Pilih kelas lain atau tambahkan peserta didik melalui menu Peserta Didik.'
                  : 'Ubah atau hapus kata kunci pencarian untuk melihat peserta didik lain.'
              }
            />
          ) : (
            <div className="space-y-3">
              {phaseIndicators.map((ind) => {
                const draft = getEffectiveDraft(selectedStudent.id, ind.id);
                const existing = getExistingRecord(selectedStudent.id, ind.id);
                const detId = makeMutabaahRecordId(
                  academicYearId,
                  selectedStudent.id,
                  ind.id,
                  date,
                  source
                );
                const queued = queuedDocMap.get(detId);
                const draftKey = `${selectedStudent.id}|${ind.id}`;
                const isDirty = Boolean(drafts[draftKey]);

                return (
                  <article
                    key={ind.id}
                    className={`rounded-2xl border bg-white p-4 space-y-3 ${
                      isDirty ? 'border-toska-400 ring-1 ring-toska-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-500">
                          {MUTABAAH_CATEGORY_LABELS[ind.category]}
                        </p>
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {ind.label}
                        </h3>
                        {ind.description && (
                          <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                            {ind.description}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        {queued ? (
                          <span className="text-[11px] font-semibold text-[#b45309]">
                            Antre offline · {MUTABAAH_LOCATION_LABELS[draft.location || location]}
                          </span>
                        ) : existing ? (
                          <span className="text-[11px] font-semibold text-toska-700">
                            Tersimpan · {MUTABAAH_LOCATION_LABELS[existing.location]}
                            {existing.revisionCount > 1 ? ` (rev ${existing.revisionCount})` : ''}
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400">
                            Belum dipantau
                          </span>
                        )}
                      </div>
                    </div>

                    {renderCodeButtons(selectedStudent.id, ind.id, draft)}

                    {(draft.achievementCode !== null || existing) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <input
                          type="text"
                          value={draft.notes}
                          disabled={!canWrite || saving}
                          maxLength={400}
                          onChange={(e) =>
                            updateDraft(selectedStudent.id, ind.id, { notes: e.target.value })
                          }
                          placeholder="Catatan singkat (opsional)"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs sm:text-sm text-slate-800 focus:border-toska-600 focus:bg-white focus:outline-none"
                        />
                        {existing && isDirty && (
                          <input
                            type="text"
                            value={draft.changeReason}
                            disabled={!canWrite || saving}
                            maxLength={250}
                            onChange={(e) =>
                              updateDraft(selectedStudent.id, ind.id, {
                                changeReason: e.target.value,
                              })
                            }
                            placeholder="Alasan perubahan (opsional)"
                            className="w-full rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs text-slate-800 focus:border-amber-500 focus:bg-white focus:outline-none"
                          />
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Class Quick Input Mode */
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="mut-class-indicator"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Indikator yang Dipantau
              </label>
              <select
                id="mut-class-indicator"
                value={selectedIndicatorId}
                onChange={(e) => setSelectedIndicatorId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-toska-600 focus:outline-none"
              >
                {phaseIndicators.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.label} ({MUTABAAH_CATEGORY_LABELS[ind.category]})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="mut-class-search"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Cari Peserta Didik
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="mut-class-search"
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Ketik nama siswa..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {!selectedIndicator || filteredStudents.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="Tidak ada peserta didik pada filter ini"
              description="Periksa kata kunci pencarian atau pilih kelas lain."
            />
          ) : (
            <div className="space-y-2.5">
              {filteredStudents.map((stu, idx) => {
                const draft = getEffectiveDraft(stu.id, selectedIndicator.id);
                const existing = getExistingRecord(stu.id, selectedIndicator.id);
                const detId = makeMutabaahRecordId(
                  academicYearId,
                  stu.id,
                  selectedIndicator.id,
                  date,
                  source
                );
                const queued = queuedDocMap.get(detId);
                const isDirty = Boolean(drafts[`${stu.id}|${selectedIndicator.id}`]);

                return (
                  <div
                    key={stu.id}
                    className={`rounded-2xl border bg-white p-3.5 space-y-2.5 ${
                      isDirty ? 'border-toska-400 ring-1 ring-toska-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          <span className="font-mono text-xs text-slate-400 mr-1.5">
                            {idx + 1}.
                          </span>
                          {stu.fullName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {stu.nis ? `NIS ${stu.nis}` : 'Tanpa NIS'}
                        </p>
                      </div>
                      <span className="text-[11px] font-medium shrink-0 text-right">
                        {queued ? (
                          <span className="text-[#b45309] font-semibold">
                            Antre offline · {MUTABAAH_LOCATION_LABELS[draft.location || location]}
                          </span>
                        ) : existing ? (
                          <span className="text-toska-700 font-semibold">
                            Tersimpan · {MUTABAAH_LOCATION_LABELS[existing.location]}
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum dipantau</span>
                        )}
                      </span>
                    </div>

                    {renderCodeButtons(stu.id, selectedIndicator.id, draft, true)}

                    {draft.achievementCode !== null && (
                      <input
                        type="text"
                        value={draft.notes}
                        disabled={!canWrite || saving}
                        maxLength={400}
                        onChange={(e) =>
                          updateDraft(stu.id, selectedIndicator.id, { notes: e.target.value })
                        }
                        placeholder="Catatan singkat (opsional)"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-800 focus:border-toska-600 focus:bg-white focus:outline-none"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sticky mobile-friendly action bar */}
      {canWrite && (
        <div className="sticky bottom-3 z-20 rounded-2xl border border-slate-200 bg-white/95 backdrop-blur p-3 shadow-lg flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-xs font-medium text-slate-600 tabular-nums px-1">
            {changedEntries.length > 0
              ? `${changedEntries.length} catatan siap disimpan`
              : 'Ketuk M, B, atau – untuk mencatat'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || changedEntries.length === 0}
              onClick={() => void handleSave(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-toska-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
            {mode === 'individual' && filteredStudents.length > 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-toska-600 bg-toska-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-toska-800 hover:bg-toska-100 disabled:opacity-50"
              >
                {changedEntries.length > 0 ? 'Simpan & Lanjut' : 'Siswa Berikutnya'}
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
