import React, { useEffect, useState } from 'react';
import { Download, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAcademicYears } from '../../context/AcademicYearContext';
import { useToast } from '../../context/ToastContext';
import { updateSchoolIdentity } from '../../repositories/schoolRepository';
import { updateOwnProfile } from '../../repositories/userProfileRepository';
import { recordAuditLog } from '../../repositories/auditLogRepository';
import { getFriendlyFirebaseError } from '../../services/errorHandler';
import { validateSchoolForm } from '../../utils/validators';
import { DEFAULT_SCHOOL_NAME, DEFAULT_SCHOOL_NPSN, SCHOOL_LOGO_URL } from '../../utils/constants';
import type { SchoolFormInput } from '../../types';

export function SchoolSettingsPage() {
  const { user, profile, school, refreshSession } = useAuth();
  const { academicYears } = useAcademicYears();
  const { showToast } = useToast();

  const isAdmin = profile?.role === 'admin';

  const [schoolForm, setSchoolForm] = useState<SchoolFormInput>({
    name: school?.name || DEFAULT_SCHOOL_NAME,
    npsn: school?.npsn || DEFAULT_SCHOOL_NPSN,
    educationLevel: school?.educationLevel || 'Sekolah Dasar (SD)',
    address: school?.address || '',
    headmasterName: school?.headmasterName || '',
    headmasterNip: school?.headmasterNip || '',
    paiTeacherName: school?.paiTeacherName || '',
    paiTeacherNip: school?.paiTeacherNip || '',
  });
  const [schoolErrors, setSchoolErrors] = useState<Record<string, string>>({});
  const [savingSchool, setSavingSchool] = useState(false);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [nip, setNip] = useState(profile?.nip || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (school) {
      setSchoolForm({
        name: school.name,
        npsn: school.npsn,
        educationLevel: school.educationLevel,
        address: school.address,
        headmasterName: school.headmasterName,
        headmasterNip: school.headmasterNip || '',
        paiTeacherName: school.paiTeacherName,
        paiTeacherNip: school.paiTeacherNip || '',
      });
    }
  }, [school]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setNip(profile.nip || '');
    }
  }, [profile]);

  async function handleSaveSchool(e: React.FormEvent) {
    e.preventDefault();
    const check = validateSchoolForm(schoolForm);
    if (!check.valid) {
      setSchoolErrors(check.errors);
      return;
    }
    if (!user || !profile || !school) return;

    setSavingSchool(true);
    setSchoolErrors({});
    try {
      await updateSchoolIdentity(school.schoolId, user.uid, schoolForm);
      await recordAuditLog({
        schoolId: school.schoolId,
        actorUid: user.uid,
        actorName: profile.displayName,
        actorRole: profile.role,
        action: 'UPDATE_SCHOOL_IDENTITY',
        entityType: 'school',
        entityId: school.schoolId,
        summary: `Memperbarui identitas sekolah ${schoolForm.name}`,
      });
      await refreshSession();
      showToast({
        type: 'success',
        title: 'Identitas sekolah disimpan',
        description: `${schoolForm.name} berhasil diperbarui.`,
      });
    } catch (err) {
      setSchoolErrors({ form: getFriendlyFirebaseError(err) });
    } finally {
      setSavingSchool(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user || displayName.trim().length < 2) {
      showToast({
        type: 'error',
        title: 'Nama tidak valid',
        description: 'Nama lengkap minimal 2 karakter.',
      });
      return;
    }
    setSavingProfile(true);
    try {
      await updateOwnProfile(user.uid, { displayName, nip });
      await refreshSession();
      showToast({
        type: 'success',
        title: 'Profil diperbarui',
        description: 'Informasi akun Anda telah tersimpan.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal menyimpan profil',
        description: getFriendlyFirebaseError(err),
      });
    } finally {
      setSavingProfile(false);
    }
  }

  function handleExportJsonBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      school,
      academicYears,
      note: 'Backup manual JSON (alternatif gratis Spark Plan). Tidak mencakup kredensial autentikasi.',
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-pai-${school?.schoolId || 'sekolah'}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast({
      type: 'success',
      title: 'Backup JSON diunduh',
      description: 'Simpan berkas ini di tempat aman sebagai cadangan lokal.',
    });
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Identitas Sekolah & Profil
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Kelola identitas resmi satuan pendidikan, profil pengguna, dan ekspor cadangan data lokal.
        </p>
      </div>

      {/* Own profile */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Profil Akun Anda</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Peran ({profile?.role === 'admin' ? 'Administrator' : 'Guru PAI'}) dan status aktif hanya dapat diubah oleh Administrator lain.
        </p>
        <form onSubmit={handleSaveProfile} className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-sm font-medium text-slate-700 mb-1.5">
              Nama Lengkap
            </label>
            <input
              id="prof-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>
          <div>
            <label htmlFor="prof-nip" className="block text-sm font-medium text-slate-700 mb-1.5">
              NIP (Opsional)
            </label>
            <input
              id="prof-nip"
              type="text"
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between pt-2">
            <p className="text-xs text-slate-500">{profile?.email}</p>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-4 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
            </button>
          </div>
        </form>
      </section>

      {/* School identity */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3.5">
            <img
              src={SCHOOL_LOGO_URL}
              alt={`Logo ${schoolForm.name || DEFAULT_SCHOOL_NAME}`}
              className="h-14 w-14 shrink-0 rounded-full border border-slate-200 bg-white object-contain p-0.5"
            />
            <div>
              <h2 className="text-base font-bold text-slate-900">Identitas Sekolah</h2>
              <p className="text-xs text-slate-500">
                Digunakan untuk kop laporan, sertifikat tahfidz, dan arsip administrasi.
              </p>
            </div>
          </div>
          {!isAdmin && (
            <span className="text-xs font-medium text-[#d97706]">Hanya baca (khusus Admin)</span>
          )}
        </div>

        <form onSubmit={handleSaveSchool} noValidate className="space-y-4">
          {schoolErrors.form && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#c44536]" role="alert">
              {schoolErrors.form}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sch-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                Nama Sekolah
              </label>
              <input
                id="sch-name"
                disabled={!isAdmin}
                type="text"
                value={schoolForm.name}
                onChange={(e) => setSchoolForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
              {schoolErrors.name && <p className="mt-1 text-xs text-[#c44536]">{schoolErrors.name}</p>}
            </div>
            <div>
              <label htmlFor="sch-npsn" className="block text-sm font-medium text-slate-700 mb-1.5">
                NPSN
              </label>
              <input
                id="sch-npsn"
                disabled={!isAdmin}
                type="text"
                maxLength={8}
                value={schoolForm.npsn}
                onChange={(e) => setSchoolForm((f) => ({ ...f, npsn: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
              {schoolErrors.npsn && <p className="mt-1 text-xs text-[#c44536]">{schoolErrors.npsn}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sch-level" className="block text-sm font-medium text-slate-700 mb-1.5">
                Jenjang
              </label>
              <input
                id="sch-level"
                disabled={!isAdmin}
                type="text"
                value={schoolForm.educationLevel}
                onChange={(e) => setSchoolForm((f) => ({ ...f, educationLevel: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
            </div>
            <div>
              <label htmlFor="sch-address" className="block text-sm font-medium text-slate-700 mb-1.5">
                Alamat Sekolah
              </label>
              <input
                id="sch-address"
                disabled={!isAdmin}
                type="text"
                value={schoolForm.address}
                onChange={(e) => setSchoolForm((f) => ({ ...f, address: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sch-hm" className="block text-sm font-medium text-slate-700 mb-1.5">
                Nama Kepala Sekolah
              </label>
              <input
                id="sch-hm"
                disabled={!isAdmin}
                type="text"
                value={schoolForm.headmasterName}
                onChange={(e) => setSchoolForm((f) => ({ ...f, headmasterName: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
            </div>
            <div>
              <label htmlFor="sch-hm-nip" className="block text-sm font-medium text-slate-700 mb-1.5">
                NIP Kepala Sekolah
              </label>
              <input
                id="sch-hm-nip"
                disabled={!isAdmin}
                type="text"
                value={schoolForm.headmasterNip}
                onChange={(e) => setSchoolForm((f) => ({ ...f, headmasterNip: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sch-pai" className="block text-sm font-medium text-slate-700 mb-1.5">
                Nama Guru PAI Utama
              </label>
              <input
                id="sch-pai"
                disabled={!isAdmin}
                type="text"
                value={schoolForm.paiTeacherName}
                onChange={(e) => setSchoolForm((f) => ({ ...f, paiTeacherName: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
            </div>
            <div>
              <label htmlFor="sch-pai-nip" className="block text-sm font-medium text-slate-700 mb-1.5">
                NIP Guru PAI
              </label>
              <input
                id="sch-pai-nip"
                disabled={!isAdmin}
                type="text"
                value={schoolForm.paiTeacherNip}
                onChange={(e) => setSchoolForm((f) => ({ ...f, paiTeacherNip: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 disabled:bg-slate-50 disabled:text-slate-600 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingSchool}
                className="inline-flex items-center gap-2 rounded-lg bg-toska-600 px-5 py-2 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {savingSchool ? 'Menyimpan...' : 'Simpan Identitas Sekolah'}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Local Backup */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Cadangan Data Manual (JSON)</h2>
          <p className="mt-0.5 text-xs text-slate-500 max-w-xl leading-relaxed">
            Firebase Spark Plan tidak menyertakan backup terjadwal otomatis. Gunakan ekspor JSON ini
            secara berkala untuk menyimpan salinan identitas sekolah dan tahun ajaran ke perangkat lokal.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportJsonBackup}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          Unduh Backup JSON
        </button>
      </section>
    </div>
  );
}
