import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import {
  downloadPrintedCardImportTemplate,
  parsePrintedCardImportFile,
  type ParsedPrintedCardSpreadsheet,
} from '../../utils/mutabaahPrintedCardExcel';
import {
  validatePrintedCardImportRows,
  type PrintedCardImportStudentPlan,
  type PrintedCardStudentImportStatus,
} from '../../utils/mutabaahPrintedCardImportUtils';
import {
  HOME_REPORT_STATUS_META,
  detectExistingHomeReport,
} from '../../utils/mutabaahHomeUtils';
import { formatShortDayMonth } from '../../utils/mutabaahRecapUtils';
import { getActiveFamilyForStudent } from '../../utils/mutabaahFamilyUtils';
import type {
  ClassRoom,
  FamilyAccount,
  FamilyLink,
  MutabaahHomeReport,
  MutabaahIndicator,
  Student,
} from '../../types';

export interface PrintedCardBulkImportOutcome {
  importedStudents: number;
  savedRecords: number;
  failed: Array<{ studentName: string; message: string }>;
}

interface MutabaahPrintedCardImportPanelProps {
  schoolName: string;
  academicYearId: string;
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  homeReports: MutabaahHomeReport[];
  familyAccounts: FamilyAccount[];
  familyLinks: FamilyLink[];
  weekDates: string[];
  weekStart: string;
  weekEnd: string;
  selectedClassId: string;
  onChangeClassId: (classId: string) => void;
  defaultReceivedDate: string;
  onChangeDefaultReceivedDate: (dateIso: string) => void;
  isOnline: boolean;
  canWrite: boolean;
  onBulkImport: (params: {
    classRoom: ClassRoom;
    plans: PrintedCardImportStudentPlan[];
    targetStatus: 'draft' | 'masuk';
    weekStart: string;
    weekEnd: string;
    indicators: MutabaahIndicator[];
    fileName: string;
    familyLookup: (studentId: string) => { familyAccountId?: string; familyCode?: string };
    onProgress?: (current: number, total: number, studentName: string) => void;
  }) => Promise<PrintedCardBulkImportOutcome>;
  onFinishToReports: () => void;
}

const STATUS_BADGE: Record<
  PrintedCardStudentImportStatus,
  { label: string; className: string }
> = {
  ready: {
    label: 'Siap Diimpor',
    className: 'bg-toska-50 text-toska-800 border-toska-200',
  },
  skip_empty: {
    label: 'Kosong (Dilewati)',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  blocked_portal: {
    label: 'Sudah via Portal',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
  blocked_locked: {
    label: 'Terkunci',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  error: {
    label: 'Perlu Perbaikan',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
};

export function MutabaahPrintedCardImportPanel({
  schoolName,
  academicYearId,
  classes,
  students,
  indicators,
  homeReports,
  familyAccounts,
  familyLinks,
  weekDates,
  weekStart,
  weekEnd,
  selectedClassId,
  onChangeClassId,
  defaultReceivedDate,
  onChangeDefaultReceivedDate,
  isOnline,
  canWrite,
  onBulkImport,
  onFinishToReports,
}: MutabaahPrintedCardImportPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [targetStatus, setTargetStatus] = useState<'draft' | 'masuk'>('masuk');
  const [templateScope, setTemplateScope] = useState<'all' | 'selected'>('selected');
  const [selectedTemplateStudentIds, setSelectedTemplateStudentIds] = useState<string[]>([]);
  const [templateStudentSearch, setTemplateStudentSearch] = useState('');
  const [excludedReadyIds, setExcludedReadyIds] = useState<string[]>([]);
  const [parsed, setParsed] = useState<ParsedPrintedCardSpreadsheet | null>(null);
  const [parseError, setParseError] = useState('');
  const [templateMessage, setTemplateMessage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; name: string } | null>(null);
  const [outcome, setOutcome] = useState<PrintedCardBulkImportOutcome | null>(null);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0] || null,
    [classes, selectedClassId]
  );

  const classStudents = useMemo(
    () =>
      selectedClass
        ? students
            .filter((s) => s.status === 'active' && s.currentClassId === selectedClass.id)
            .sort((a, b) => a.fullName.localeCompare(b.fullName))
        : [],
    [students, selectedClass]
  );

  const phaseIndicators = useMemo(
    () =>
      selectedClass
        ? indicators
            .filter((i) => i.isActive && i.phase === selectedClass.phase)
            .sort((a, b) => a.orderIndex - b.orderIndex || a.label.localeCompare(b.label))
        : [],
    [indicators, selectedClass]
  );

  const validation = useMemo(() => {
    if (!parsed || !selectedClass) return null;
    return validatePrintedCardImportRows({
      academicYearId,
      classRoom: selectedClass,
      weekStart,
      weekDates,
      defaultReceivedDate,
      students,
      indicators,
      existingReports: homeReports,
      headers: parsed.headers,
      rows: parsed.rows,
    });
  }, [
    parsed,
    selectedClass,
    academicYearId,
    weekStart,
    weekDates,
    defaultReceivedDate,
    students,
    indicators,
    homeReports,
  ]);

  const reportByStudentWeek = useMemo(() => {
    const map = new Map<string, MutabaahHomeReport>();
    if (!selectedClass) return map;
    for (const stu of classStudents) {
      const rep = detectExistingHomeReport(homeReports, academicYearId, stu.id, weekStart);
      if (rep) map.set(stu.id, rep);
    }
    return map;
  }, [homeReports, academicYearId, weekStart, classStudents, selectedClass]);

  const unsubmittedStudentIds = useMemo(
    () =>
      classStudents
        .filter((s) => {
          const rep = reportByStudentWeek.get(s.id);
          return !rep || rep.status === 'draft';
        })
        .map((s) => s.id),
    [classStudents, reportByStudentWeek]
  );

  // Reset subset selection when switching class
  useEffect(() => {
    setSelectedTemplateStudentIds([]);
    setTemplateStudentSearch('');
  }, [selectedClass?.id]);

  // Keep selected IDs restricted to current class active students
  const validSelectedTemplateIds = useMemo(() => {
    const activeSet = new Set(classStudents.map((s) => s.id));
    return selectedTemplateStudentIds.filter((id) => activeSet.has(id));
  }, [selectedTemplateStudentIds, classStudents]);

  const filteredTemplateStudents = useMemo(() => {
    const q = templateStudentSearch.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter((s) =>
      `${s.fullName} ${s.nis}`.toLowerCase().includes(q)
    );
  }, [classStudents, templateStudentSearch]);

  const effectiveTemplateStudentsCount =
    templateScope === 'all' ? classStudents.length : validSelectedTemplateIds.length;

  const readyPlans = useMemo(
    () => validation?.plans.filter((p) => p.status === 'ready') || [],
    [validation]
  );

  const selectedReadyPlans = useMemo(() => {
    const excluded = new Set(excludedReadyIds);
    return readyPlans.filter((p) => !excluded.has(p.student.id));
  }, [readyPlans, excludedReadyIds]);

  const allReadyChecked =
    readyPlans.length > 0 && selectedReadyPlans.length === readyPlans.length;

  function toggleTemplateStudent(studentId: string) {
    setSelectedTemplateStudentIds((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  }

  function toggleReadyStudent(studentId: string) {
    setExcludedReadyIds((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  }

  function toggleAllReadyStudents() {
    if (allReadyChecked) {
      setExcludedReadyIds(readyPlans.map((p) => p.student.id));
    } else {
      setExcludedReadyIds([]);
    }
  }

  function handleDownloadTemplate() {
    if (!selectedClass) return;
    if (templateScope === 'selected' && validSelectedTemplateIds.length === 0) {
      setTemplateMessage('Pilih minimal 1 peserta didik atau ubah cakupan ke Semua Murid Kelas.');
      return;
    }
    setTemplateMessage('');
    const fileName = downloadPrintedCardImportTemplate({
      schoolName,
      classRoom: selectedClass,
      weekDates,
      defaultReceivedDate,
      students,
      indicators,
      selectedStudentIds:
        templateScope === 'selected' ? validSelectedTemplateIds : undefined,
    });
    setTemplateMessage(
      `Template "${fileName}" (${effectiveTemplateStudentsCount} murid) berhasil diunduh.`
    );
  }

  async function handleFileSelected(file: File | null | undefined) {
    if (!file) return;
    setParseError('');
    setOutcome(null);
    setTemplateMessage('');
    try {
      const result = await parsePrintedCardImportFile(file);
      setParsed(result);
      setExcludedReadyIds([]);
    } catch (err) {
      setParsed(null);
      setParseError(err instanceof Error ? err.message : 'Gagal membaca berkas Excel.');
    }
  }

  function handleResetFile() {
    setParsed(null);
    setParseError('');
    setOutcome(null);
    setExcludedReadyIds([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleConfirmImport() {
    if (!selectedClass || !parsed || selectedReadyPlans.length === 0) return;
    if (!canWrite || !isOnline) {
      setParseError('Diperlukan koneksi online dengan akun Guru/Admin untuk menyimpan hasil impor.');
      return;
    }

    setImporting(true);
    setParseError('');
    setOutcome(null);
    setProgress({ current: 0, total: selectedReadyPlans.length, name: '' });

    try {
      const res = await onBulkImport({
        classRoom: selectedClass,
        plans: selectedReadyPlans,
        targetStatus,
        weekStart,
        weekEnd,
        indicators: phaseIndicators,
        fileName: parsed.fileName,
        familyLookup: (studentId) => {
          const ctx = getActiveFamilyForStudent(studentId, familyAccounts, familyLinks);
          return {
            familyAccountId: ctx?.account.id,
            familyCode: ctx?.account.familyCode,
          };
        },
        onProgress: (current, total, studentName) => {
          setProgress({ current, total, name: studentName });
        },
      });
      setOutcome(res);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Gagal menjalankan impor kartu cetak.');
    } finally {
      setImporting(false);
      setProgress(null);
    }
  }

  if (!selectedClass) {
    return (
      <EmptyState
        icon={<FileSpreadsheet className="h-5 w-5" />}
        title="Belum ada kelas aktif"
        description="Tambahkan kelas I–VI terlebih dahulu untuk mengunduh template impor kartu cetak."
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Step 1: Configuration & Template Download */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-slate-900">
              1. Pilih Kelas, Beberapa Murid &amp; Unduh Template Excel (.xlsx)
            </p>
            <p className="text-xs text-slate-500">
              Unduh template untuk <strong>seluruh kelas</strong> atau <strong>beberapa murid terpilih</strong> dalam{' '}
              {selectedClass.name} ({phaseIndicators.length} indikator aktif Fase {selectedClass.phase}, pekan{' '}
              <strong>
                {formatShortDayMonth(weekStart)} – {formatShortDayMonth(weekEnd)}
              </strong>
              ).
            </p>
          </div>
          <button
            type="button"
            disabled={
              classStudents.length === 0 ||
              phaseIndicators.length === 0 ||
              effectiveTemplateStudentsCount === 0
            }
            onClick={handleDownloadTemplate}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-50 shrink-0"
          >
            <Download className="h-4 w-4" />
            Unduh Template ({effectiveTemplateStudentsCount} Murid)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="imp-card-class" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Kelas Sasaran
            </label>
            <select
              id="imp-card-class"
              value={selectedClass.id}
              onChange={(e) => {
                onChangeClassId(e.target.value);
                setOutcome(null);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · Fase {c.phase}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="imp-card-received" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Tanggal Penerimaan Default
            </label>
            <input
              id="imp-card-received"
              type="date"
              value={defaultReceivedDate}
              onChange={(e) => onChangeDefaultReceivedDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="imp-card-status" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Status Laporan Setelah Impor
            </label>
            <select
              id="imp-card-status"
              value={targetStatus}
              onChange={(e) => setTargetStatus(e.target.value as 'draft' | 'masuk')}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="masuk">Tandai Masuk (Menunggu Verifikasi)</option>
              <option value="draft">Simpan sebagai Draf</option>
            </select>
          </div>
        </div>

        {/* Student Subset Picker within the Same Class */}
        {classStudents.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Users className="h-4 w-4 text-toska-700" />
                <span>Cakupan Murid dalam {selectedClass.name}</span>
                <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-mono text-toska-800">
                  {effectiveTemplateStudentsCount}/{classStudents.length} murid ·{' '}
                  {effectiveTemplateStudentsCount * phaseIndicators.length} baris
                </span>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTemplateScope('selected')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    templateScope === 'selected'
                      ? 'bg-toska-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pilih Beberapa Murid
                </button>
                <button
                  type="button"
                  onClick={() => setTemplateScope('all')}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                    templateScope === 'all'
                      ? 'bg-toska-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Semua Murid ({classStudents.length})
                </button>
              </div>
            </div>

            {templateScope === 'selected' && (
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={templateStudentSearch}
                      onChange={(e) => setTemplateStudentSearch(e.target.value)}
                      placeholder="Cari nama atau NIS murid di kelas ini..."
                      className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setSelectedTemplateStudentIds(unsubmittedStudentIds)}
                      className="rounded-md border border-toska-300 bg-toska-50 px-2.5 py-1.5 font-semibold text-toska-800 hover:bg-toska-100"
                    >
                      Belum Mengirim ({unsubmittedStudentIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTemplateStudentIds(classStudents.map((s) => s.id))
                      }
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTemplateStudentIds([])}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                  {filteredTemplateStudents.length === 0 ? (
                    <p className="p-3 text-center text-xs text-slate-500">
                      Tidak ada murid yang cocok dengan pencarian.
                    </p>
                  ) : (
                    filteredTemplateStudents.map((stu) => {
                      const checked = validSelectedTemplateIds.includes(stu.id);
                      const rep = reportByStudentWeek.get(stu.id);
                      const statusMeta = rep
                        ? HOME_REPORT_STATUS_META[rep.status]
                        : HOME_REPORT_STATUS_META.belum_mengirim;
                      const isPortal = rep?.channel === 'PORTAL_ORANG_TUA';
                      const isLocked = Boolean(rep?.isLocked);

                      return (
                        <label
                          key={stu.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer transition-colors ${
                            checked ? 'bg-toska-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTemplateStudent(stu.id)}
                              className="h-4 w-4 accent-toska-600 rounded shrink-0"
                            />
                            <span className="truncate">
                              <span className="font-semibold text-slate-900">{stu.fullName}</span>
                              {stu.nis && (
                                <span className="ml-1.5 font-mono text-[10px] text-slate-500">
                                  NIS {stu.nis}
                                </span>
                              )}
                            </span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              isPortal
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : statusMeta.className
                            }`}
                          >
                            {isLocked && <Lock className="h-2.5 w-2.5" />}
                            {isPortal ? 'Sudah via Portal' : statusMeta.shortLabel}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
                {validSelectedTemplateIds.length === 0 && (
                  <p className="text-[11px] font-medium text-amber-800">
                    Centang minimal 1 murid yang mengumpulkan kartu cetak, atau klik{' '}
                    <strong>Belum Mengirim</strong> untuk memilih otomatis.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
          <strong>Kode valid di Excel:</strong>{' '}
          <span className="font-mono font-semibold text-toska-800">M</span> (Mandiri) ·{' '}
          <span className="font-mono font-semibold text-amber-800">B</span> (Bimbingan/Diingatkan) ·{' '}
          <span className="font-mono font-semibold text-slate-800">–</span> atau{' '}
          <span className="font-mono font-semibold text-slate-800">-</span> (Belum Terlaksana) ·{' '}
          <strong>kosong</strong> (Belum Dipantau — tidak akan diubah menjadi Belum Terlaksana).
        </div>

        {templateMessage && (
          <p className="text-xs font-medium text-toska-800 bg-toska-50 border border-toska-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {templateMessage}
          </p>
        )}

        {(classStudents.length === 0 || phaseIndicators.length === 0) && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            {classStudents.length === 0
              ? `Belum ada peserta didik aktif di ${selectedClass.name}.`
              : `Belum ada indikator aktif untuk Fase ${selectedClass.phase}. Aktifkan dulu pada menu Pengaturan Indikator.`}
          </p>
        )}
      </div>

      {/* Step 2: File Upload */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-slate-900">
            2. Unggah Berkas Hasil Pengisian (.xlsx / .xls / .csv)
          </p>
          {parsed && (
            <button
              type="button"
              onClick={handleResetFile}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
              Ganti Berkas
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => void handleFileSelected(e.target.files?.[0])}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFileSelected(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
            dragging
              ? 'border-toska-600 bg-toska-50'
              : 'border-slate-300 bg-slate-50/70 hover:border-toska-500 hover:bg-toska-50/40'
          }`}
        >
          <Upload className="mx-auto h-6 w-6 text-toska-700" />
          <p className="mt-2 text-xs font-semibold text-slate-900">
            {parsed
              ? `Berkas dimuat: ${parsed.fileName} (sheet "${parsed.sheetName}")`
              : 'Klik untuk memilih berkas Excel atau tarik ke sini'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Maksimal 5 MB &amp; 1.500 baris per impor. Pemrosesan awal dilakukan di perangkat sebelum disimpan.
          </p>
        </div>

        {parseError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}
      </div>

      {/* Step 3: Live Validation Preview */}
      {validation && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-slate-900">
              3. Pratinjau &amp; Validasi Data ({validation.summary.totalRowsRead} baris terbaca)
            </p>
            {validation.missingDayHeaders.length > 0 && validation.detectedDayColumns.length > 0 && (
              <span className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5">
                Kolom hari tidak ditemukan: {validation.missingDayHeaders.join(', ')}
              </span>
            )}
          </div>

          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
            <div className="rounded-lg border border-toska-200 bg-toska-50/60 p-3">
              <p className="text-toska-800">Siap Diimpor</p>
              <p className="mt-0.5 font-mono text-xl font-bold text-toska-900">
                {validation.summary.readyStudents}
              </p>
              <p className="text-[10px] text-toska-800/80">
                {validation.summary.readyRecords} catatan harian
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-slate-600">Kosong (Dilewati)</p>
              <p className="mt-0.5 font-mono text-xl font-bold text-slate-800">
                {validation.summary.skippedEmptyStudents}
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
              <p className="text-amber-800">Terkunci / Portal</p>
              <p className="mt-0.5 font-mono text-xl font-bold text-amber-900">
                {validation.summary.blockedLockedStudents + validation.summary.blockedPortalStudents}
              </p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50/60 p-3">
              <p className="text-red-700">Error Baris</p>
              <p className="mt-0.5 font-mono text-xl font-bold text-red-800">
                {validation.summary.errorCount}
              </p>
            </div>
          </div>

          {/* Per-student plan table */}
          {validation.plans.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[680px] border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                    <th className="p-2.5 w-10 text-center">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua murid siap impor"
                        disabled={readyPlans.length === 0}
                        checked={allReadyChecked}
                        onChange={toggleAllReadyStudents}
                        className="h-4 w-4 accent-toska-600 rounded"
                      />
                    </th>
                    <th className="p-2.5 font-semibold">Peserta Didik</th>
                    <th className="p-2.5 font-semibold">M / B / – / Kosong</th>
                    <th className="p-2.5 font-semibold">Tgl Terima &amp; No. Kartu</th>
                    <th className="p-2.5 font-semibold">Status</th>
                    <th className="p-2.5 font-semibold">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {validation.plans.map((plan) => {
                    const meta = STATUS_BADGE[plan.status];
                    const isReady = plan.status === 'ready';
                    const checked = isReady && !excludedReadyIds.includes(plan.student.id);
                    return (
                      <tr key={plan.student.id} className={checked ? 'bg-toska-50/30' : ''}>
                        <td className="p-2.5 text-center">
                          <input
                            type="checkbox"
                            aria-label={`Pilih impor ${plan.student.fullName}`}
                            disabled={!isReady}
                            checked={checked}
                            onChange={() => toggleReadyStudent(plan.student.id)}
                            className="h-4 w-4 accent-toska-600 rounded disabled:opacity-30"
                          />
                        </td>
                        <td className="p-2.5 font-semibold text-slate-900">
                          {plan.student.fullName}
                          <div className="text-[10px] font-normal text-slate-500 font-mono">
                            {plan.student.nis ? `NIS ${plan.student.nis} · ` : ''}
                            {plan.rowCount} indikator
                          </div>
                        </td>
                        <td className="p-2.5 font-mono tabular-nums text-slate-700">
                          {plan.mCount} / {plan.bCount} / {plan.belumCount} / {plan.emptyCount}
                        </td>
                        <td className="p-2.5 text-slate-600 tabular-nums">
                          {plan.receivedDate}
                          {plan.cardReference && (
                            <div className="text-[10px] text-slate-500">#{plan.cardReference}</div>
                          )}
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.className}`}
                          >
                            {plan.status === 'blocked_locked' && <Lock className="h-3 w-3" />}
                            {meta.label}
                          </span>
                        </td>
                        <td className="p-2.5 text-[11px] text-slate-600">{plan.reason}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Detailed row errors */}
          {validation.errors.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50/60 p-3 space-y-2">
              <p className="text-xs font-bold text-red-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" />
                Detail Kesalahan ({validation.errors.length})
              </p>
              <div className="max-h-48 overflow-y-auto divide-y divide-red-100 text-[11px] text-red-900">
                {validation.errors.slice(0, 50).map((err, i) => (
                  <div key={`${err.rowNumber}-${err.column}-${i}`} className="py-1.5">
                    <span className="font-mono font-semibold">Baris {err.rowNumber}</span> ·{' '}
                    <strong>{err.studentLabel}</strong> ({err.column}): {err.message}
                  </div>
                ))}
                {validation.errors.length > 50 && (
                  <p className="pt-1.5 italic">
                    ...dan {validation.errors.length - 50} kesalahan lainnya.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-600">
              {progress ? (
                <span className="font-medium text-toska-800">
                  Menyimpan {progress.current}/{progress.total}: {progress.name || '...'}
                </span>
              ) : (
                <span>
                  Sumber data tersimpan otomatis sebagai{' '}
                  <code className="font-semibold text-slate-800">KARTU_CETAK</code>.
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={importing || !canWrite || !isOnline || selectedReadyPlans.length === 0}
              onClick={() => void handleConfirmImport()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {importing
                ? 'Sedang Mengimpor...'
                : `Impor ${selectedReadyPlans.length} Murid ke KARTU_CETAK`}
            </button>
          </div>

          {!isOnline && (
            <p className="text-xs font-medium text-amber-700">
              Koneksi online diperlukan untuk menyimpan hasil impor kartu cetak ke database.
            </p>
          )}
        </div>
      )}

      {/* Completion Outcome */}
      {outcome && (
        <div
          className={`rounded-xl border p-4 space-y-2 text-xs ${
            outcome.failed.length > 0
              ? 'border-amber-200 bg-amber-50 text-amber-950'
              : 'border-toska-200 bg-toska-50 text-toska-950'
          }`}
        >
          <p className="font-bold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Impor Selesai: {outcome.importedStudents} siswa berhasil disimpan ({outcome.savedRecords}{' '}
            catatan harian diperbarui).
          </p>
          {outcome.failed.length > 0 && (
            <ul className="list-disc pl-5 space-y-0.5 text-amber-900">
              {outcome.failed.map((f, i) => (
                <li key={`${f.studentName}-${i}`}>
                  <strong>{f.studentName}</strong>: {f.message}
                </li>
              ))}
            </ul>
          )}
          <div className="pt-1 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onFinishToReports}
              className="rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
            >
              Lihat Laporan Masuk &amp; Verifikasi
            </button>
            <button
              type="button"
              onClick={handleResetFile}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Impor Berkas Lain
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
