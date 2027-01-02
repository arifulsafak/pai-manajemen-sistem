import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Camera,
  CheckCircle2,
  Eye,
  History,
  KeyRound,
  Link2,
  Lock,
  Mail,
  Plus,
  Power,
  Printer,
  Search,
  ShieldAlert,
  Trash2,
  Unlink,
  Users,
} from 'lucide-react';
import { EmptyState } from '../../components/StateViews';
import { StudentAvatar } from '../../components/StudentAvatar';
import { validateStudentPhotoFile } from '../../utils/studentPhotoUtils';
import {
  DEFAULT_RELATIONSHIP_LABELS,
  FAMILY_GOOGLE_STATUS_META,
  FAMILY_LINK_ACTION_LABELS,
  FAMILY_PIN_STATUS_META,
  buildFamilyDashboardView,
  canFamilyAccessStudent,
  findActiveFamilyLinkForStudent,
  generateSuggestedFamilyCode,
  getFamilyGoogleStatus,
  normalizeFamilyCode,
  validateCreateFamilyAccountForm,
  validateFamilyGoogleEmailChange,
  validateTransferChildRequest,
} from '../../utils/mutabaahFamilyUtils';
import { HOME_CHANNEL_LABELS, HOME_REPORT_STATUS_META } from '../../utils/mutabaahHomeUtils';
import {
  formatShortDayMonth,
  getTodayLocalIso,
  getWeekDatesFromAnchor,
} from '../../utils/mutabaahRecapUtils';
import { MUTABAAH_CODE_META } from '../../utils/mutabaahUtils';
import type {
  ClassRoom,
  FamilyAccount,
  FamilyLink,
  FamilyLinkAction,
  FamilyLinkLog,
  MutabaahHomeReport,
  MutabaahIndicator,
  MutabaahRecord,
  Student,
} from '../../types';

type FamilySubView = 'accounts' | 'preview' | 'logs';

interface MutabaahFamiliesTabProps {
  isAdmin: boolean;
  isOnline: boolean;
  classes: ClassRoom[];
  students: Student[];
  indicators: MutabaahIndicator[];
  records: MutabaahRecord[];
  homeReports: MutabaahHomeReport[];
  familyAccounts: FamilyAccount[];
  familyLinks: FamilyLink[];
  familyLinkLogs: FamilyLinkLog[];
  onCreateAccount: (params: {
    familyCode: string;
    guardianName: string;
    contactPhone: string;
    linkedGoogleEmail?: string;
    notes: string;
    relationshipLabel: string;
    selectedStudents: Student[];
  }) => Promise<void>;
  onLinkChild: (params: {
    family: FamilyAccount;
    student: Student;
    relationshipLabel: string;
    reason: string;
  }) => Promise<void>;
  onUnlinkChild: (params: {
    family: FamilyAccount;
    link: FamilyLink;
    reason: string;
  }) => Promise<void>;
  onTransferChild: (params: {
    sourceFamily: FamilyAccount;
    targetFamily: FamilyAccount;
    sourceLink: FamilyLink;
    relationshipLabel: string;
    reason: string;
  }) => Promise<void>;
  onSetActiveState: (params: {
    family: FamilyAccount;
    isActive: boolean;
    reason: string;
  }) => Promise<void>;
  onRequestPinReset: (params: {
    family: FamilyAccount;
    reason: string;
  }) => Promise<void>;
  onUpdateGoogleEmail: (params: {
    family: FamilyAccount;
    linkedGoogleEmail: string;
    reason: string;
  }) => Promise<void>;
  onUpdateStudentPhoto: (params: {
    studentId: string;
    studentName: string;
    file?: File | null;
    remove?: boolean;
  }) => Promise<void>;
  onOpenPrintFamilyCards: (familyId: string) => void;
  onOpenStudentCardInput: (student: Student) => void;
}

export function MutabaahFamiliesTab({
  isAdmin,
  isOnline,
  classes,
  students,
  indicators,
  records,
  homeReports,
  familyAccounts,
  familyLinks,
  familyLinkLogs,
  onCreateAccount,
  onLinkChild,
  onUnlinkChild,
  onTransferChild,
  onSetActiveState,
  onRequestPinReset,
  onUpdateGoogleEmail,
  onUpdateStudentPhoto,
  onOpenPrintFamilyCards,
  onOpenStudentCardInput,
}: MutabaahFamiliesTabProps) {
  const [subView, setSubView] = useState<FamilySubView>('accounts');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form state
  const [familyCode, setFamilyCode] = useState(() =>
    generateSuggestedFamilyCode(familyAccounts)
  );
  const [guardianName, setGuardianName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [linkedGoogleEmail, setLinkedGoogleEmail] = useState('');
  const [relationshipLabel, setRelationshipLabel] = useState('Orang Tua / Wali');
  const [notes, setNotes] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [createError, setCreateError] = useState('');
  const [busy, setBusy] = useState(false);

  // Inline action panel state
  const [actionPanel, setActionPanel] = useState<
    | null
    | { type: 'link'; familyId: string }
    | { type: 'unlink'; familyId: string; linkId: string }
    | { type: 'transfer'; familyId: string; linkId: string }
    | { type: 'toggle-active'; familyId: string; nextActive: boolean }
    | { type: 'pin-reset'; familyId: string }
    | { type: 'google-email'; familyId: string; confirmUnlink?: boolean }
    | { type: 'student-photo'; familyId: string; linkId: string }
  >(null);
  const [actionStudentId, setActionStudentId] = useState('');
  const [actionTargetFamilyId, setActionTargetFamilyId] = useState('');
  const [actionGoogleEmail, setActionGoogleEmail] = useState('');
  const [actionRelation, setActionRelation] = useState('Orang Tua / Wali');
  const [actionReason, setActionReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionPhotoFile, setActionPhotoFile] = useState<File | null>(null);
  const [actionPhotoPreviewUrl, setActionPhotoPreviewUrl] = useState('');
  const actionPhotoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (actionPhotoPreviewUrl) {
        URL.revokeObjectURL(actionPhotoPreviewUrl);
      }
    };
  }, [actionPhotoPreviewUrl]);

  // Preview Dashboard Keluarga state
  const [previewFamilyId, setPreviewFamilyId] = useState<string>(
    familyAccounts[0]?.id || ''
  );
  const [previewChildId, setPreviewChildId] = useState<string>('');

  // Logs filter
  const [logActionFilter, setLogActionFilter] = useState<'all' | FamilyLinkAction>('all');
  const [logSearch, setLogSearch] = useState('');

  const weekDates = useMemo(() => getWeekDatesFromAnchor(getTodayLocalIso()), []);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];

  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const studentById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const activeStudents = useMemo(
    () =>
      students
        .filter((s) => s.status === 'active')
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students]
  );

  const activeLinksByFamily = useMemo(() => {
    const map = new Map<string, FamilyLink[]>();
    for (const link of familyLinks) {
      if (!link.isActive) continue;
      const arr = map.get(link.familyId) || [];
      arr.push(link);
      map.set(link.familyId, arr);
    }
    return map;
  }, [familyLinks]);

  const unlinkedStudents = useMemo(
    () => activeStudents.filter((s) => !findActiveFamilyLinkForStudent(familyLinks, s.id)),
    [activeStudents, familyLinks]
  );

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return familyAccounts.filter((acc) => {
      if (statusFilter === 'active' && !acc.isActive) return false;
      if (statusFilter === 'inactive' && acc.isActive) return false;
      if (!q) return true;
      const childNames = (activeLinksByFamily.get(acc.id) || [])
        .map((l) => l.studentName)
        .join(' ');
      const haystack = `${acc.familyCode} ${acc.guardianName} ${acc.contactPhone} ${acc.linkedGoogleEmail || ''} ${childNames}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [familyAccounts, statusFilter, search, activeLinksByFamily]);

  const filteredCreateStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return activeStudents.filter((s) => {
      if (!q) return true;
      const clsName = classById.get(s.currentClassId)?.name || '';
      return `${s.fullName} ${s.nis} ${clsName}`.toLowerCase().includes(q);
    });
  }, [activeStudents, studentSearch, classById]);

  const effectivePreviewFamily =
    familyAccounts.find((a) => a.id === previewFamilyId) || familyAccounts[0] || null;

  const previewChildren = useMemo(() => {
    if (!effectivePreviewFamily) return [];
    return buildFamilyDashboardView({
      account: effectivePreviewFamily,
      links: familyLinks,
      students,
      classes,
      indicators,
      records,
      homeReports,
      weekStart,
      weekEnd,
    });
  }, [
    effectivePreviewFamily,
    familyLinks,
    students,
    classes,
    indicators,
    records,
    homeReports,
    weekStart,
    weekEnd,
  ]);

  const selectedPreviewChild =
    previewChildren.find((c) => c.student.id === previewChildId) ||
    previewChildren[0] ||
    null;

  const selectedChildAccess = useMemo(() => {
    if (!effectivePreviewFamily || !selectedPreviewChild) return { allowed: false };
    return canFamilyAccessStudent(
      effectivePreviewFamily,
      familyLinks,
      selectedPreviewChild.student.id
    );
  }, [effectivePreviewFamily, familyLinks, selectedPreviewChild]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return familyLinkLogs.filter((log) => {
      if (logActionFilter !== 'all' && log.action !== logActionFilter) return false;
      if (!q) return true;
      return `${log.familyCode} ${log.studentName} ${log.reason} ${log.actorName} ${log.previousValue} ${log.newValue}`
        .toLowerCase()
        .includes(q);
    });
  }, [familyLinkLogs, logActionFilter, logSearch]);

  function openCreateForm() {
    setFamilyCode(generateSuggestedFamilyCode(familyAccounts));
    setGuardianName('');
    setContactPhone('');
    setLinkedGoogleEmail('');
    setNotes('');
    setRelationshipLabel('Orang Tua / Wali');
    setSelectedStudentIds([]);
    setCreateError('');
    setShowCreateForm(true);
  }

  function toggleStudentSelection(studentId: string) {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  }

  function closeActionPanel() {
    setActionPanel(null);
    setActionStudentId('');
    setActionTargetFamilyId('');
    setActionGoogleEmail('');
    setActionReason('');
    setActionError('');
    setActionPhotoFile(null);
    setActionPhotoPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    if (actionPhotoInputRef.current) {
      actionPhotoInputRef.current.value = '';
    }
  }

  async function handleSubmitCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateError('');
    const check = validateCreateFamilyAccountForm({
      familyCode,
      guardianName,
      contactPhone,
      linkedGoogleEmail,
      notes,
      selectedStudentIds,
      relationshipLabel,
      existingAccounts: familyAccounts,
      existingLinks: familyLinks,
    });
    if (!check.valid) {
      setCreateError(Object.values(check.errors)[0] || 'Data akun keluarga belum valid.');
      return;
    }
    const chosenStudents = activeStudents.filter((s) =>
      selectedStudentIds.includes(s.id)
    );
    setBusy(true);
    try {
      await onCreateAccount({
        familyCode: check.normalizedCode,
        guardianName,
        contactPhone,
        linkedGoogleEmail,
        notes,
        relationshipLabel,
        selectedStudents: chosenStudents,
      });
      setShowCreateForm(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Gagal membuat akun keluarga.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmLink(family: FamilyAccount) {
    setActionError('');
    const student = activeStudents.find((s) => s.id === actionStudentId);
    if (!student) {
      setActionError('Pilih peserta didik yang akan dihubungkan.');
      return;
    }
    const already = findActiveFamilyLinkForStudent(familyLinks, student.id);
    if (already) {
      setActionError(
        `${student.fullName} sudah terhubung ke ${already.familyCode}. Gunakan tombol Pindahkan Wali.`
      );
      return;
    }
    setBusy(true);
    try {
      await onLinkChild({
        family,
        student,
        relationshipLabel: actionRelation,
        reason: actionReason || 'Penambahan anak oleh admin',
      });
      closeActionPanel();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menghubungkan anak.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmUnlink(family: FamilyAccount, link: FamilyLink) {
    setActionError('');
    if (actionReason.trim().length < 5) {
      setActionError('Tuliskan alasan pelepasan hubungan minimal 5 karakter.');
      return;
    }
    setBusy(true);
    try {
      await onUnlinkChild({ family, link, reason: actionReason });
      closeActionPanel();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal melepaskan hubungan anak.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmTransfer(sourceFamily: FamilyAccount, link: FamilyLink) {
    setActionError('');
    const targetFamily =
      familyAccounts.find((a) => a.id === actionTargetFamilyId) || null;
    const check = validateTransferChildRequest({
      sourceFamily,
      targetFamily,
      studentId: link.studentId,
      reason: actionReason,
      existingLinks: familyLinks,
    });
    if (!check.valid || !targetFamily) {
      setActionError(check.error || 'Data pemindahan wali tidak valid.');
      return;
    }
    setBusy(true);
    try {
      await onTransferChild({
        sourceFamily,
        targetFamily,
        sourceLink: link,
        relationshipLabel: actionRelation,
        reason: actionReason,
      });
      closeActionPanel();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memindahkan hubungan wali.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmToggleActive(family: FamilyAccount, nextActive: boolean) {
    setActionError('');
    if (actionReason.trim().length < 5) {
      setActionError('Alasan perubahan status akun wajib minimal 5 karakter.');
      return;
    }
    setBusy(true);
    try {
      await onSetActiveState({ family, isActive: nextActive, reason: actionReason });
      closeActionPanel();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui status akun.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmPinReset(family: FamilyAccount) {
    setActionError('');
    setBusy(true);
    try {
      await onRequestPinReset({
        family,
        reason: actionReason || 'Permintaan reset PIN aman oleh admin',
      });
      closeActionPanel();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mencatat permintaan reset PIN.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmGoogleEmail(family: FamilyAccount) {
    setActionError('');
    const result = validateFamilyGoogleEmailChange({
      familyId: family.id,
      currentEmail: family.linkedGoogleEmail,
      nextEmail: actionGoogleEmail,
      existingAccounts: familyAccounts,
      allowEmpty: false,
    });
    if (!result.valid) {
      setActionError(result.error || 'Email Google wali tidak valid.');
      return;
    }
    setBusy(true);
    try {
      await onUpdateGoogleEmail({
        family,
        linkedGoogleEmail: result.normalizedEmail,
        reason:
          actionReason.trim() ||
          (result.mode === 'replace'
            ? 'Penggantian email Google wali'
            : 'Penautan email Google wali'),
      });
      closeActionPanel();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui email Google wali.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlinkGoogleEmail(family: FamilyAccount) {
    setActionError('');
    setBusy(true);
    try {
      await onUpdateGoogleEmail({
        family,
        linkedGoogleEmail: '',
        reason: actionReason.trim() || 'Pelepasan tautan email Google wali',
      });
      closeActionPanel();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal melepas tautan email Google wali.');
    } finally {
      setBusy(false);
    }
  }

  function handleSelectActionPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    setActionError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateStudentPhotoFile(file);
    if (!check.valid) {
      setActionError(check.error || 'File foto tidak valid.');
      e.target.value = '';
      return;
    }
    const nextUrl = URL.createObjectURL(file);
    setActionPhotoPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setActionPhotoFile(file);
  }

  async function handleSaveActionStudentPhoto(link: FamilyLink) {
    if (!actionPhotoFile) {
      setActionError('Pilih file foto siswa terlebih dahulu.');
      return;
    }
    setActionError('');
    setBusy(true);
    try {
      await onUpdateStudentPhoto({
        studentId: link.studentId,
        studentName: link.studentName,
        file: actionPhotoFile,
      });
      closeActionPanel();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mengunggah foto siswa.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveActionStudentPhoto(link: FamilyLink) {
    setActionError('');
    setBusy(true);
    try {
      await onUpdateStudentPhoto({
        studentId: link.studentId,
        studentName: link.studentName,
        remove: true,
      });
      closeActionPanel();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menghapus foto siswa.');
    } finally {
      setBusy(false);
    }
  }

  const totalMultiChildFamilies = useMemo(
    () => familyAccounts.filter((a) => (activeLinksByFamily.get(a.id) || []).length >= 2).length,
    [familyAccounts, activeLinksByFamily]
  );

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
          {(
            [
              { id: 'accounts', label: 'Daftar Akun Keluarga', icon: Users },
              { id: 'preview', label: 'Pratinjau Dashboard Keluarga', icon: Eye },
              { id: 'logs', label: 'Riwayat Hubungan', icon: History },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubView(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-toska-700 shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>

        {subView === 'accounts' && isAdmin && isOnline && (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700"
          >
            <Plus className="h-4 w-4" />
            Tambah Akun Keluarga
          </button>
        )}
      </div>

      {/* Security transparency banner */}
      <div className="rounded-xl border border-toska-200 bg-toska-50/60 p-3.5 flex items-start gap-2.5 text-xs text-toska-950">
        <ShieldAlert className="h-4 w-4 text-toska-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Portal Orang Tua Aktif (Login Google):</strong> Daftarkan <strong>Email Google Wali</strong> pada akun keluarga agar orang tua dapat masuk ke Portal Orang Tua secara mandiri (terisolasi per{' '}
          <code className="text-[11px]">studentId</code>, tanpa akses menu guru atau nilai). Jalur <strong>Kartu Cetak</strong> tetap aktif untuk wali tanpa email Google. Login <em>ID Keluarga + PIN</em> tidak diaktifkan tanpa server backend demi keamanan.
        </p>
      </div>

      {/* ================================================================= */}
      {/* SUB-VIEW 1: DAFTAR AKUN KELUARGA                                  */}
      {/* ================================================================= */}
      {subView === 'accounts' && (
        <div className="space-y-4">
          {/* Compact KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-slate-500">Akun Keluarga</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {familyAccounts.length}
              </p>
            </div>
            <div className="rounded-xl border border-toska-200 bg-toska-50/40 p-3.5">
              <p className="text-toska-800">Keluarga Multi-Anak</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-toska-800">
                {totalMultiChildFamilies}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-slate-500">Siswa Terhubung</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {familyLinks.filter((l) => l.isActive).length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-slate-500">Belum Terhubung</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-700">
                {unlinkedStudents.length}
              </p>
            </div>
          </div>

          {!isAdmin && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              Mode baca untuk Guru PAI. Pembuatan akun, penautan/penggantian email Google, penautan/pelepasan anak, pemindahan wali, penonaktifan, dan permintaan reset PIN hanya dapat dilakukan oleh Admin.
            </p>
          )}

          {/* Create Family Account Form */}
          {showCreateForm && isAdmin && (
            <form
              onSubmit={handleSubmitCreate}
              className="rounded-2xl border border-toska-200 bg-toska-50/30 p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Buat Akun Keluarga Baru (1 atau Banyak Anak)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Tutup
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    ID Keluarga Unik *
                  </label>
                  <input
                    type="text"
                    value={familyCode}
                    onChange={(e) => setFamilyCode(normalizeFamilyCode(e.target.value))}
                    maxLength={30}
                    placeholder="mis. KEL-001"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono uppercase text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Orang Tua / Wali *
                  </label>
                  <input
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    maxLength={120}
                    placeholder="Contoh: Bapak Ahmad / Ibu Siti"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nomor Kontak (Opsional)
                  </label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    maxLength={30}
                    placeholder="08xxxxxxxxxx"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Hubungan Wali
                  </label>
                  <select
                    value={relationshipLabel}
                    onChange={(e) => setRelationshipLabel(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {DEFAULT_RELATIONSHIP_LABELS.map((lbl) => (
                      <option key={lbl} value={lbl}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Email Google Wali untuk Login Portal (Opsional)
                  </label>
                  <input
                    type="email"
                    value={linkedGoogleEmail}
                    onChange={(e) => setLinkedGoogleEmail(e.target.value)}
                    maxLength={200}
                    placeholder="contoh: wali.murid@gmail.com — kosongkan jika hanya memakai Kartu Cetak"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Hubungkan Peserta Didik (dipilih: {selectedStudentIds.length} / maks. 10) *
                  </label>
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama/kelas siswa..."
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {filteredCreateStudents.map((stu) => {
                    const existingLink = findActiveFamilyLinkForStudent(familyLinks, stu.id);
                    const cls = classById.get(stu.currentClassId);
                    const checked = selectedStudentIds.includes(stu.id);
                    return (
                      <label
                        key={stu.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                          existingLink ? 'bg-slate-50 text-slate-400 cursor-not-allowed' : 'cursor-pointer hover:bg-toska-50/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={Boolean(existingLink)}
                            onChange={() => toggleStudentSelection(stu.id)}
                            className="h-4 w-4 accent-toska-600"
                          />
                          <span className="font-semibold text-slate-900 truncate">
                            {stu.fullName}
                          </span>
                          <span className="text-slate-500">
                            {cls ? `${cls.name} · Fase ${cls.phase}` : `Kelas ${stu.currentGrade}`}
                          </span>
                        </div>
                        {existingLink && (
                          <span className="text-[10px] font-mono text-amber-700 shrink-0">
                            Di {existingLink.familyCode}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Catatan Admin (Opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={400}
                  placeholder="Catatan tambahan (jangan pernah menulis PIN di sini)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              {createError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {createError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-4 py-2 text-xs font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {busy ? 'Menyimpan...' : 'Simpan Akun Keluarga'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            </form>
          )}

          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari ID keluarga, nama wali, nomor kontak, atau nama anak..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900"
              />
            </div>
            <select
              aria-label="Filter status akun keluarga"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="all">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </div>

          {filteredAccounts.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="Belum ada akun keluarga"
              description="Tambahkan akun keluarga dan hubungkan 1 atau beberapa peserta didik (kakak-beradik) agar kartu cetak dan pemantauan terkelompok rapi."
              actionLabel={isAdmin && isOnline ? 'Tambah Akun Keluarga' : undefined}
              onAction={isAdmin && isOnline ? openCreateForm : undefined}
            />
          ) : (
            <div className="space-y-3">
              {filteredAccounts.map((acc) => {
                const links = activeLinksByFamily.get(acc.id) || [];
                const pinMeta = FAMILY_PIN_STATUS_META[acc.pinStatus];
                const googleMeta = FAMILY_GOOGLE_STATUS_META[getFamilyGoogleStatus(acc)];
                const isPanelForFamily = actionPanel?.familyId === acc.id;

                return (
                  <div
                    key={acc.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 ${
                      acc.isActive ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-toska-800 bg-toska-50 border border-toska-200 rounded px-2 py-0.5">
                            {acc.familyCode}
                          </span>
                          <h3 className="text-sm font-bold text-slate-900">{acc.guardianName}</h3>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              acc.isActive
                                ? 'bg-toska-50 text-toska-800 border-toska-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            {acc.isActive ? 'Aktif' : 'Nonaktif'}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${googleMeta.className}`}
                          >
                            {googleMeta.label}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${pinMeta.className}`}
                          >
                            PIN: {pinMeta.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {acc.linkedGoogleEmail ? `Google: ${acc.linkedGoogleEmail} · ` : ''}
                          {acc.contactPhone ? `Kontak: ${acc.contactPhone} · ` : ''}
                          {links.length} anak terhubung
                          {acc.deactivatedReason ? ` · Alasan nonaktif: ${acc.deactivatedReason}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewFamilyId(acc.id);
                            setPreviewChildId(links[0]?.studentId || '');
                            setSubView('preview');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-toska-300 bg-toska-50 px-3 py-1.5 text-xs font-semibold text-toska-800 hover:bg-toska-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Dashboard Keluarga
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPrintFamilyCards(acc.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Cetak Kartu ({links.length})
                        </button>
                        {isAdmin && isOnline && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setActionPanel({ type: 'link', familyId: acc.id });
                                setActionStudentId(unlinkedStudents[0]?.id || '');
                                setActionRelation('Orang Tua / Wali');
                                setActionReason('');
                                setActionError('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                              Tambah Anak
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionPanel({
                                  type: 'google-email',
                                  familyId: acc.id,
                                  confirmUnlink: false,
                                });
                                setActionGoogleEmail('');
                                setActionReason('');
                                setActionError('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-toska-200 bg-toska-50 px-2.5 py-1.5 text-xs font-semibold text-toska-800 hover:bg-toska-100"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              {acc.linkedGoogleEmail ? 'Ganti Email' : 'Tautkan Email'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionPanel({ type: 'pin-reset', familyId: acc.id });
                                setActionReason('');
                                setActionError('');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Reset PIN
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionPanel({
                                  type: 'toggle-active',
                                  familyId: acc.id,
                                  nextActive: !acc.isActive,
                                });
                                setActionReason('');
                                setActionError('');
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                                acc.isActive
                                  ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                  : 'border-toska-200 bg-toska-50 text-toska-800 hover:bg-toska-100'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" />
                              {acc.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Linked children list */}
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/40">
                      {links.length === 0 ? (
                        <p className="p-3 text-xs text-slate-500">
                          Belum ada anak yang terhubung pada akun ini.
                        </p>
                      ) : (
                        links.map((link) => {
                          const linkedStu = studentById.get(link.studentId);
                          const effectivePhoto = linkedStu?.photoURL || link.studentPhotoURL || '';
                          return (
                            <div
                              key={link.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <StudentAvatar
                                  name={link.studentName}
                                  photoURL={effectivePhoto}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate">{link.studentName}</p>
                                  <p className="text-slate-500">
                                    {link.className} · Fase {link.phase} · {link.relationshipLabel}
                                  </p>
                                </div>
                              </div>
                              {isAdmin && isOnline && (
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActionPanel({
                                        type: 'student-photo',
                                        familyId: acc.id,
                                        linkId: link.id,
                                      });
                                      setActionPhotoFile(null);
                                      setActionPhotoPreviewUrl((prev) => {
                                        if (prev) URL.revokeObjectURL(prev);
                                        return '';
                                      });
                                      setActionError('');
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-toska-300 bg-toska-50 px-2 py-1 text-[11px] font-semibold text-toska-900 hover:bg-toska-100"
                                  >
                                    <Camera className="h-3 w-3" />
                                    {effectivePhoto ? 'Ganti Foto' : 'Foto Siswa'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const otherFam = familyAccounts.find(
                                        (f) => f.id !== acc.id && f.isActive
                                      );
                                      setActionPanel({
                                        type: 'transfer',
                                        familyId: acc.id,
                                        linkId: link.id,
                                      });
                                      setActionTargetFamilyId(otherFam?.id || '');
                                      setActionRelation(link.relationshipLabel);
                                      setActionReason('');
                                      setActionError('');
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                                  >
                                    <ArrowRightLeft className="h-3 w-3" />
                                    Pindahkan Wali
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActionPanel({
                                        type: 'unlink',
                                        familyId: acc.id,
                                        linkId: link.id,
                                      });
                                      setActionReason('');
                                      setActionError('');
                                    }}
                                    className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                                  >
                                    <Unlink className="h-3 w-3" />
                                    Lepaskan
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Inline Action Drawer */}
                    {isPanelForFamily && actionPanel?.type === 'link' && (
                      <div className="rounded-xl border border-toska-200 bg-toska-50/40 p-3.5 space-y-2.5 text-xs">
                        <p className="font-bold text-toska-900">Hubungkan Anak ke {acc.familyCode}</p>
                        {unlinkedStudents.length === 0 ? (
                          <p className="text-slate-600">
                            Semua peserta didik aktif sudah terhubung ke akun keluarga. Gunakan tombol <strong>Pindahkan Wali</strong> jika perlu memindahkan siswa.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={actionStudentId}
                              onChange={(e) => setActionStudentId(e.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                            >
                              {unlinkedStudents.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.fullName} ({classById.get(s.currentClassId)?.name || s.currentGrade})
                                </option>
                              ))}
                            </select>
                            <select
                              value={actionRelation}
                              onChange={(e) => setActionRelation(e.target.value)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                            >
                              {DEFAULT_RELATIONSHIP_LABELS.map((l) => (
                                <option key={l} value={l}>
                                  {l}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={actionReason}
                              onChange={(e) => setActionReason(e.target.value)}
                              placeholder="Alasan / keterangan"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                            />
                          </div>
                        )}
                        {actionError && <p className="font-medium text-red-700">{actionError}</p>}
                        <div className="flex items-center gap-2">
                          {unlinkedStudents.length > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleConfirmLink(acc)}
                              className="rounded-lg bg-toska-600 px-3 py-1.5 font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                            >
                              Simpan Hubungan
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={closeActionPanel}
                            className="px-2.5 py-1.5 font-medium text-slate-600"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}

                    {isPanelForFamily && actionPanel?.type === 'unlink' && (
                      (() => {
                        const targetLink = links.find((l) => l.id === actionPanel.linkId);
                        if (!targetLink) return null;
                        return (
                          <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5 space-y-2.5 text-xs">
                            <p className="font-bold text-red-900">
                              Lepaskan {targetLink.studentName} dari {acc.familyCode}
                            </p>
                            <p className="text-red-800">
                              Riwayat Mutaba&apos;ah anak tidak akan terhapus; hubungan ditandai nonaktif dan tercatat di log audit.
                            </p>
                            <input
                              type="text"
                              value={actionReason}
                              onChange={(e) => setActionReason(e.target.value)}
                              placeholder="Alasan pelepasan wajib diisi (min. 5 karakter)..."
                              className="w-full rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                            />
                            {actionError && <p className="font-medium text-red-700">{actionError}</p>}
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleConfirmUnlink(acc, targetLink)}
                                className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                              >
                                Konfirmasi Lepaskan
                              </button>
                              <button type="button" onClick={closeActionPanel} className="px-2.5 py-1.5 text-slate-600">
                                Batal
                              </button>
                            </div>
                          </div>
                        );
                      })()
                    )}

                    {isPanelForFamily && actionPanel?.type === 'transfer' && (
                      (() => {
                        const targetLink = links.find((l) => l.id === actionPanel.linkId);
                        if (!targetLink) return null;
                        const destOptions = familyAccounts.filter(
                          (f) => f.id !== acc.id && f.isActive
                        );
                        return (
                          <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 space-y-2.5 text-xs">
                            <p className="font-bold text-amber-950">
                              Pindahkan Wali untuk {targetLink.studentName}
                            </p>
                            {destOptions.length === 0 ? (
                              <p className="text-amber-900">
                                Buat akun keluarga tujuan terlebih dahulu sebelum memindahkan hubungan anak.
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <select
                                  value={actionTargetFamilyId}
                                  onChange={(e) => setActionTargetFamilyId(e.target.value)}
                                  className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                >
                                  {destOptions.map((d) => (
                                    <option key={d.id} value={d.id}>
                                      {d.familyCode} — {d.guardianName}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={actionRelation}
                                  onChange={(e) => setActionRelation(e.target.value)}
                                  className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                >
                                  {DEFAULT_RELATIONSHIP_LABELS.map((l) => (
                                    <option key={l} value={l}>
                                      {l}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={actionReason}
                                  onChange={(e) => setActionReason(e.target.value)}
                                  placeholder="Alasan pemindahan wajib diisi..."
                                  className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                                />
                              </div>
                            )}
                            {actionError && <p className="font-medium text-red-700">{actionError}</p>}
                            <div className="flex items-center gap-2">
                              {destOptions.length > 0 && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleConfirmTransfer(acc, targetLink)}
                                  className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                                >
                                  Pindahkan Sekarang
                                </button>
                              )}
                              <button type="button" onClick={closeActionPanel} className="px-2.5 py-1.5 text-slate-600">
                                Batal
                              </button>
                            </div>
                          </div>
                        );
                      })()
                    )}

                    {isPanelForFamily && actionPanel?.type === 'toggle-active' && (
                      <div className="rounded-xl border border-slate-300 bg-slate-50 p-3.5 space-y-2.5 text-xs">
                        <p className="font-bold text-slate-900">
                          {actionPanel.nextActive ? 'Aktifkan Kembali' : 'Nonaktifkan'} Akun{' '}
                          {acc.familyCode}
                        </p>
                        <input
                          type="text"
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          placeholder="Tuliskan alasan resmi (min. 5 karakter)..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                        />
                        {actionError && <p className="font-medium text-red-700">{actionError}</p>}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleConfirmToggleActive(acc, actionPanel.nextActive)
                            }
                            className={`rounded-lg px-3 py-1.5 font-semibold text-white disabled:opacity-60 ${
                              actionPanel.nextActive
                                ? 'bg-toska-600 hover:bg-toska-700'
                                : 'bg-red-600 hover:bg-red-700'
                            }`}
                          >
                            Konfirmasi
                          </button>
                          <button type="button" onClick={closeActionPanel} className="px-2.5 py-1.5 text-slate-600">
                            Batal
                          </button>
                        </div>
                      </div>
                    )}

                    {isPanelForFamily && actionPanel?.type === 'google-email' && (
                      <div className="rounded-xl border border-toska-200 bg-toska-50/50 p-3.5 space-y-3 text-xs">
                        <div className="space-y-1">
                          <p className="font-bold text-toska-950">
                            {acc.linkedGoogleEmail
                              ? `Ganti Email Google Login Portal — ${acc.familyCode}`
                              : `Tautkan Email Google Login Portal — ${acc.familyCode}`}
                          </p>
                          {acc.linkedGoogleEmail ? (
                            <p className="text-toska-900 leading-relaxed">
                              Email aktif saat ini:{' '}
                              <span className="font-mono font-semibold text-toska-950">
                                {acc.linkedGoogleEmail}
                              </span>{' '}
                              (
                              {acc.linkedAuthUid
                                ? 'sudah terikat akun Google'
                                : 'menunggu login pertama'}
                              ). Mengganti email akan langsung mencabut akses akun Google lama dan melepaskan ikatan login sebelumnya agar email baru dapat login ulang secara mandiri.
                            </p>
                          ) : (
                            <p className="text-toska-900 leading-relaxed">
                              Wali murid yang masuk menggunakan email Google ini akan diarahkan ke Portal Orang Tua khusus untuk anak yang terhubung pada {acc.familyCode}.
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="space-y-1">
                            <span className="block text-[11px] font-semibold text-toska-900">
                              {acc.linkedGoogleEmail ? 'Email Google Baru' : 'Email Google Wali'}
                            </span>
                            <input
                              type="email"
                              value={actionGoogleEmail}
                              onChange={(e) => setActionGoogleEmail(e.target.value)}
                              maxLength={200}
                              placeholder={
                                acc.linkedGoogleEmail
                                  ? 'email.baru@gmail.com'
                                  : 'wali.murid@gmail.com'
                              }
                              className="w-full rounded-lg border border-toska-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="block text-[11px] font-semibold text-toska-900">
                              Alasan Perubahan (opsional)
                            </span>
                            <input
                              type="text"
                              value={actionReason}
                              onChange={(e) => setActionReason(e.target.value)}
                              placeholder={
                                acc.linkedGoogleEmail
                                  ? 'Mis. ganti HP / email lama tidak aktif...'
                                  : 'Catatan penautan email...'
                              }
                              className="w-full rounded-lg border border-toska-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                            />
                          </label>
                        </div>

                        {actionError && <p className="font-medium text-red-700">{actionError}</p>}

                        {actionPanel.confirmUnlink && acc.linkedGoogleEmail ? (
                          <div className="rounded-lg border border-red-200 bg-red-50/80 p-3 space-y-2">
                            <p className="text-red-900">
                              Lepas tautan email{' '}
                              <span className="font-mono font-semibold">
                                {acc.linkedGoogleEmail}
                              </span>{' '}
                              dari {acc.familyCode}? Akses login Google wali saat ini akan langsung dicabut.
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleUnlinkGoogleEmail(acc)}
                                className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                              >
                                Ya, Lepas Tautan
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setActionPanel({
                                    type: 'google-email',
                                    familyId: acc.id,
                                    confirmUnlink: false,
                                  })
                                }
                                className="px-2.5 py-1.5 text-slate-700"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busy || !actionGoogleEmail.trim()}
                                onClick={() => void handleConfirmGoogleEmail(acc)}
                                className="rounded-lg bg-toska-600 px-3 py-1.5 font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                              >
                                {acc.linkedGoogleEmail ? 'Simpan Email Baru' : 'Tautkan Email'}
                              </button>
                              <button
                                type="button"
                                onClick={closeActionPanel}
                                className="px-2.5 py-1.5 text-slate-600"
                              >
                                Batal
                              </button>
                            </div>
                            {acc.linkedGoogleEmail && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setActionPanel({
                                    type: 'google-email',
                                    familyId: acc.id,
                                    confirmUnlink: true,
                                  })
                                }
                                className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                              >
                                Lepas Tautan Email
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {isPanelForFamily && actionPanel?.type === 'pin-reset' && (
                      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 space-y-2.5 text-xs">
                        <p className="font-bold text-blue-950">
                          Permintaan Reset PIN Aman — {acc.familyCode}
                        </p>
                        <p className="text-blue-900 leading-relaxed">
                          Demi keamanan, sistem tidak membuat atau menyimpan PIN di frontend. Aksi ini menandai status akun menjadi <strong>Reset PIN Diminta</strong> dan mencatat log audit agar diproses oleh server backend begitu diaktifkan.
                        </p>
                        <input
                          type="text"
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          placeholder="Catatan permintaan reset PIN (opsional)..."
                          className="w-full rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                        />
                        {actionError && <p className="font-medium text-red-700">{actionError}</p>}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirmPinReset(acc)}
                            className="rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                          >
                            Catat Permintaan Reset PIN
                          </button>
                          <button type="button" onClick={closeActionPanel} className="px-2.5 py-1.5 text-slate-600">
                            Batal
                          </button>
                        </div>
                      </div>
                    )}

                    {isPanelForFamily &&
                      actionPanel?.type === 'student-photo' &&
                      (() => {
                        const targetLink = links.find((l) => l.id === actionPanel.linkId);
                        if (!targetLink) return null;
                        const currentPhoto =
                          studentById.get(targetLink.studentId)?.photoURL ||
                          targetLink.studentPhotoURL ||
                          '';
                        return (
                          <div className="rounded-xl border border-toska-200 bg-toska-50/40 p-3.5 space-y-3 text-xs">
                            <p className="font-bold text-toska-900">
                              Foto Siswa · {targetLink.studentName}
                            </p>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
                              {actionPhotoPreviewUrl ? (
                                <img
                                  src={actionPhotoPreviewUrl}
                                  alt={`Pratinjau foto ${targetLink.studentName}`}
                                  className="h-16 w-16 shrink-0 rounded-full border border-toska-200 bg-white object-cover"
                                />
                              ) : (
                                <StudentAvatar
                                  name={targetLink.studentName}
                                  photoURL={currentPhoto}
                                  size="lg"
                                />
                              )}
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <p className="text-slate-600 leading-relaxed">
                                  Foto otomatis dipotong persegi (maks 512×512 px, di bawah 2 MB) dan disinkronkan ke Dashboard Wali.
                                </p>
                                <input
                                  ref={actionPhotoInputRef}
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={handleSelectActionPhoto}
                                  className="sr-only"
                                  id={`fam-photo-${targetLink.id}`}
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => actionPhotoInputRef.current?.click()}
                                    className="inline-flex items-center gap-1 rounded-lg border border-toska-300 bg-white px-2.5 py-1.5 font-semibold text-toska-800 hover:bg-toska-50 disabled:opacity-60"
                                  >
                                    <Camera className="h-3.5 w-3.5" />
                                    {actionPhotoFile || currentPhoto ? 'Pilih Foto Baru' : 'Pilih Foto'}
                                  </button>
                                  {actionPhotoFile && (
                                    <span className="text-[11px] font-medium text-toska-800 truncate max-w-[180px]">
                                      {actionPhotoFile.name}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            {actionError && <p className="font-medium text-red-700">{actionError}</p>}
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busy || !actionPhotoFile}
                                onClick={() => void handleSaveActionStudentPhoto(targetLink)}
                                className="rounded-lg bg-toska-600 px-3 py-1.5 font-semibold text-white hover:bg-toska-700 disabled:opacity-60"
                              >
                                {busy ? 'Mengunggah...' : 'Simpan Foto'}
                              </button>
                              {currentPhoto && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleRemoveActionStudentPhoto(targetLink)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Hapus Foto
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={closeActionPanel}
                                className="px-2.5 py-1.5 text-slate-600"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW 2: PRATINJAU DASHBOARD KELUARGA (MODE ADMIN)             */}
      {/* ================================================================= */}
      {subView === 'preview' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-blue-950">
            <div className="space-y-0.5">
              <p className="font-bold">Pratinjau Dashboard Keluarga (Mode Admin)</p>
              <p className="text-blue-900/90">
                Halaman ini hanya dapat dibuka oleh Admin/Guru untuk memeriksa tata letak &amp; isolasi data per anak. Ini bukan sesi login orang tua mandiri.
              </p>
            </div>
            {familyAccounts.length > 0 && (
              <select
                aria-label="Pilih akun keluarga untuk pratinjau"
                value={effectivePreviewFamily?.id || ''}
                onChange={(e) => {
                  setPreviewFamilyId(e.target.value);
                  setPreviewChildId('');
                }}
                className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
              >
                {familyAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.familyCode} — {a.guardianName}
                  </option>
                ))}
              </select>
            )}
          </div>

          {!effectivePreviewFamily ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="Belum ada akun keluarga"
              description="Buat akun keluarga terlebih dahulu untuk melihat pratinjau dashboard multi-anak."
            />
          ) : !effectivePreviewFamily.isActive ? (
            <EmptyState
              icon={<Lock className="h-5 w-5" />}
              title={`Akun ${effectivePreviewFamily.familyCode} Sedang Nonaktif`}
              description={`Akses ke seluruh anak pada akun ini ditolak otomatis oleh sistem. Alasan: ${effectivePreviewFamily.deactivatedReason || 'Dinonaktifkan admin'}.`}
            />
          ) : (
            <div className="space-y-4">
              {/* Family header card */}
              <div className="rounded-2xl border border-toska-200 bg-gradient-to-br from-toska-700 to-toska-900 p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-toska-100 font-mono">
                    ID Keluarga: {effectivePreviewFamily.familyCode}
                  </p>
                  <h3 className="mt-0.5 text-lg font-bold">
                    {effectivePreviewFamily.guardianName}
                  </h3>
                  <p className="mt-0.5 text-xs text-toska-100">
                    Pekan berjalan: {formatShortDayMonth(weekStart)} – {formatShortDayMonth(weekEnd)} ·{' '}
                    {previewChildren.length} anak terhubung
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPrintFamilyCards(effectivePreviewFamily.id)}
                  className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-toska-900 hover:bg-toska-50"
                >
                  <Printer className="h-4 w-4" />
                  Cetak Kartu Semua Anak
                </button>
              </div>

              {/* Multi-child selector cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {previewChildren.map((child) => {
                  const isSelected = selectedPreviewChild?.student.id === child.student.id;
                  const repStatus = child.currentWeekReport?.status || 'belum_mengirim';
                  const statusMeta = HOME_REPORT_STATUS_META[repStatus];
                  return (
                    <button
                      key={child.student.id}
                      type="button"
                      onClick={() => setPreviewChildId(child.student.id)}
                      className={`text-left rounded-2xl border p-4 transition-colors space-y-2.5 ${
                        isSelected
                          ? 'border-toska-600 bg-toska-50/50 ring-2 ring-toska-600/20'
                          : 'border-slate-200 bg-white hover:border-toska-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <StudentAvatar
                            name={child.student.fullName}
                            photoURL={child.student.photoURL}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {child.student.fullName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {child.classRoom
                                ? `${child.classRoom.name} · Fase ${child.classRoom.phase}`
                                : `Kelas ${child.student.currentGrade}`}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.className}`}
                        >
                          {statusMeta.shortLabel}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums border-t border-slate-100 pt-2">
                        <span>
                          Pekan ini: <strong>{child.currentWeekFilledCount}</strong>/
                          {child.currentWeekPlannedCount}
                        </span>
                        <span className="font-mono">
                          M:{child.currentWeekMandiriCount} B:{child.currentWeekBimbinganCount} –:
                          {child.currentWeekBelumCount}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Strictly isolated child detail panel */}
              {selectedPreviewChild && selectedChildAccess.allowed && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <StudentAvatar
                        name={selectedPreviewChild.student.fullName}
                        photoURL={selectedPreviewChild.student.photoURL}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-toska-700">
                          Data Terisolasi · ID Siswa {selectedPreviewChild.student.id}
                        </p>
                        <h4 className="text-base font-bold text-slate-900 truncate">
                          {selectedPreviewChild.student.fullName}
                        </h4>
                        <p className="text-xs text-slate-500">
                          Status laporan pekan ini:{' '}
                          <strong>
                            {
                              HOME_REPORT_STATUS_META[
                                selectedPreviewChild.currentWeekReport?.status || 'belum_mengirim'
                              ].label
                            }
                          </strong>
                          {selectedPreviewChild.currentWeekReport?.isLocked && ' (Terkunci)'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenStudentCardInput(selectedPreviewChild.student)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-toska-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-toska-700 self-start sm:self-auto"
                    >
                      Input / Rekap Kartu Cetak Anak Ini
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-2">
                      <p className="font-bold text-slate-800">
                        Riwayat Laporan Mingguan ({selectedPreviewChild.recentReports.length})
                      </p>
                      {selectedPreviewChild.recentReports.length === 0 ? (
                        <p className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-slate-500">
                          Belum ada laporan rumah untuk anak ini.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                          {selectedPreviewChild.recentReports.slice(0, 6).map((rep) => (
                            <div key={rep.id} className="p-3 flex items-center justify-between gap-2">
                              <div>
                                <p className="font-semibold text-slate-900">
                                  {formatShortDayMonth(rep.weekStart)} –{' '}
                                  {formatShortDayMonth(rep.weekEnd)}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {HOME_CHANNEL_LABELS[rep.channel]} · M:{rep.mCount} B:{rep.bCount} –:
                                  {rep.belumCount}
                                </p>
                              </div>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                  HOME_REPORT_STATUS_META[rep.status].className
                                }`}
                              >
                                {HOME_REPORT_STATUS_META[rep.status].shortLabel}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="font-bold text-slate-800">
                        Catatan Rumah Terbaru Anak Ini (
                        {selectedPreviewChild.isolatedHomeRecords.length})
                      </p>
                      {selectedPreviewChild.isolatedHomeRecords.length === 0 ? (
                        <p className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-slate-500">
                          Belum ada catatan pembiasaan rumah untuk anak ini.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 max-h-64 overflow-y-auto">
                          {selectedPreviewChild.isolatedHomeRecords.slice(0, 10).map((rec) => (
                            <div key={rec.id} className="p-3 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate">
                                  {rec.indicatorLabel}
                                </p>
                                <p className="text-[11px] text-slate-500 font-mono">
                                  {rec.date} · {rec.observationSource}
                                </p>
                              </div>
                              <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                                {MUTABAAH_CODE_META[rec.achievementCode].symbol}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW 3: RIWAYAT PERUBAHAN HUBUNGAN KELUARGA (APPEND-ONLY)     */}
      {/* ================================================================= */}
      {subView === 'logs' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Cari ID keluarga, nama siswa, alasan, atau petugas..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900"
              />
            </div>
            <select
              aria-label="Filter jenis perubahan keluarga"
              value={logActionFilter}
              onChange={(e) =>
                setLogActionFilter(e.target.value as 'all' | FamilyLinkAction)
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="all">Semua Aksi</option>
              {(Object.keys(FAMILY_LINK_ACTION_LABELS) as FamilyLinkAction[]).map((k) => (
                <option key={k} value={k}>
                  {FAMILY_LINK_ACTION_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          {filteredLogs.length === 0 ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="Belum ada riwayat perubahan hubungan keluarga"
              description="Setiap pembuatan akun, penambahan/pelepasan anak, pemindahan wali, penonaktifan, dan permintaan reset PIN akan tercatat otomatis di sini."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {filteredLogs.map((log) => (
                <div key={log.id} className="p-3.5 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-toska-800 bg-toska-50 border border-toska-200 rounded px-1.5 py-0.5">
                        {log.familyCode}
                      </span>
                      <span className="font-bold text-slate-900">
                        {FAMILY_LINK_ACTION_LABELS[log.action]}
                      </span>
                      {log.studentName && (
                        <span className="text-slate-700">· {log.studentName}</span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500">Oleh {log.actorName}</span>
                  </div>
                  <p className="text-slate-600">
                    {log.previousValue} → <strong>{log.newValue}</strong>
                  </p>
                  <p className="text-slate-500 italic">Alasan: {log.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
