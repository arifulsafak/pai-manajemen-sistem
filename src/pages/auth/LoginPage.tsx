import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  EyeOff,
  Home,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { DEFAULT_SCHOOL_NAME, DEFAULT_SCHOOL_NPSN } from '../../utils/constants';
import {
  isValidEmail,
  validateLoginForm,
  validateRegisterForm,
} from '../../utils/validators';

type AuthMode = 'login' | 'register' | 'reset';

const HERO_IMAGE = '/assets/aistudio/_Pngtree_al-masjid_an-nabawi_or_prophet_s_20155981_4ec8c58b.jpg';

export function LoginPage() {
  const {
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    requestPasswordReset,
    loading,
  } = useAuth();
  const { showToast } = useToast();
  const { isOnline } = useOnlineStatus();

  const [mode, setMode] = useState<AuthMode>('login');
  const [authPortal, setAuthPortal] = useState<'school' | 'family'>('school');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [imgFailed, setImgFailed] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrors({});
    setResetSent(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});

    if (mode === 'login') {
      const check = validateLoginForm(email, password);
      if (!check.valid) {
        setErrors(check.errors);
        return;
      }
      try {
        await signInWithEmail(email, password);
      } catch (err) {
        setErrors({ form: err instanceof Error ? err.message : 'Gagal masuk.' });
      }
      return;
    }

    if (mode === 'register') {
      const check = validateRegisterForm(displayName, email, password, confirmPassword);
      if (!check.valid) {
        setErrors(check.errors);
        return;
      }
      try {
        await registerWithEmail(displayName, email, password);
        showToast({
          type: 'success',
          title: 'Akun berhasil dibuat',
          description: 'Silakan buka kotak masuk email Anda untuk memverifikasi akun.',
        });
      } catch (err) {
        setErrors({ form: err instanceof Error ? err.message : 'Gagal mendaftar.' });
      }
      return;
    }

    if (mode === 'reset') {
      if (!isValidEmail(email)) {
        setErrors({ email: 'Masukkan alamat email yang valid.' });
        return;
      }
      try {
        await requestPasswordReset(email);
        setResetSent(true);
        showToast({
          type: 'info',
          title: 'Tautan reset dikirim',
          description: 'Periksa email Anda untuk mengatur ulang kata sandi.',
        });
      } catch (err) {
        setErrors({ form: err instanceof Error ? err.message : 'Gagal mengirim reset kata sandi.' });
      }
    }
  }

  async function handleGoogleLogin(intent: 'school' | 'family' = 'school') {
    setErrors({});
    try {
      await signInWithGoogle(intent);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Gagal masuk dengan Google.' });
    }
  }

  return (
    <div className="relative min-h-screen bg-brand-950 lg:grid lg:grid-cols-12 overflow-x-clip">
      {/* Full-page Masjid Nabawi background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {!imgFailed ? (
          <img
            src={HERO_IMAGE}
            alt=""
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-center"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700" />
        )}
        <div className="absolute inset-0 bg-gradient-to-tr from-brand-950/75 via-brand-900/35 to-brand-950/45" />
      </div>

      {/* Left architectural showcase panel */}
      <aside className="relative z-10 hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between p-10 xl:p-12 text-white">
        <div className="flex items-center gap-3.5">
          <BrandMark className="h-11 w-11 shrink-0 drop-shadow-sm" variant="light" />
          <div className="drop-shadow-sm">
            <p className="font-display text-base font-bold tracking-tight text-white">
              PAI Management System
            </p>
            <p className="text-xs text-white/90">
              {DEFAULT_SCHOOL_NAME} · NPSN {DEFAULT_SCHOOL_NPSN}
            </p>
          </div>
        </div>

        <div className="max-w-xl rounded-2xl bg-brand-950/45 backdrop-blur-sm border border-white/15 p-6 xl:p-8 shadow-lg">
          <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight text-white">
            Ruang kerja akademik terpadu untuk guru Pendidikan Agama Islam.
          </h1>
          <p className="mt-4 text-sm xl:text-base text-white/90 leading-relaxed">
            Kelola tahun ajaran, perencanaan pembelajaran, jurnal mengajar, asesmen, hingga
            Jurnal Tahfidz &amp; Mutaba&apos;ah Digital kelas I sampai VI dalam satu sistem
            terpadu online dan offline.
          </p>

          <div className="mt-7 grid grid-cols-3 gap-6 border-t border-white/25 pt-5 text-sm">
            <div>
              <p className="font-mono text-lg font-semibold tabular-nums text-white">Kelas I–VI</p>
              <p className="mt-0.5 text-xs text-white/80">Jenjang Sekolah Dasar</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold tabular-nums text-white">Hybrid</p>
              <p className="mt-0.5 text-xs text-white/80">Cache &amp; antrean lokal</p>
            </div>
            <div>
              <p className="font-mono text-lg font-semibold tabular-nums text-white">RBAC</p>
              <p className="mt-0.5 text-xs text-white/80">Akses Guru &amp; Admin</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-white/90 drop-shadow-sm">
          <ShieldCheck className="h-4 w-4 shrink-0 text-brand-200" />
          <span>Dilindungi autentikasi Firebase &amp; aturan akses berbasis peran.</span>
        </div>
      </aside>

      {/* Right login workspace */}
      <main className="relative z-10 flex min-h-screen lg:col-span-6 xl:col-span-5 flex-col justify-between px-4 py-6 sm:px-8 sm:py-8 lg:px-10">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-surface/90 backdrop-blur-md border border-white/60 px-3.5 py-2 shadow-sm">
          <div className="flex items-center gap-2.5 lg:hidden min-w-0">
            <BrandMark className="h-9 w-9 shrink-0" variant="dark" />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-ink truncate">
                PAI Management
              </p>
              <p className="text-[11px] text-ink-muted truncate">{DEFAULT_SCHOOL_NAME}</p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted whitespace-nowrap">
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-brand-600" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-[var(--fig-status-warning-fg)]" />
                  <span>Offline</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="mx-auto my-6 w-full max-w-md rounded-2xl border border-white/65 bg-surface/92 p-6 sm:p-8 shadow-2xl backdrop-blur-md">
          {/* Switcher Akun Sekolah vs Portal Keluarga */}
          <div
            role="tablist"
            aria-label="Pilih portal masuk"
            className="mb-6 grid grid-cols-2 gap-1 rounded-[var(--fig-radius-lg)] border border-line bg-surface-muted p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authPortal === 'school'}
              onClick={() => setAuthPortal('school')}
              className={`min-h-[40px] rounded-[var(--fig-radius-md)] px-3 py-2 text-xs font-semibold transition-colors ${
                authPortal === 'school'
                  ? 'bg-surface text-brand-700 border border-line shadow-[var(--fig-shadow-xs)]'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Guru / Admin
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authPortal === 'family'}
              onClick={() => setAuthPortal('family')}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[var(--fig-radius-md)] px-3 py-2 text-xs font-semibold transition-colors ${
                authPortal === 'family'
                  ? 'bg-surface text-brand-700 border border-line shadow-[var(--fig-shadow-xs)]'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Home className="h-3.5 w-3.5 shrink-0" />
              Portal Orang Tua
            </button>
          </div>

          {authPortal === 'family' ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-ink">
                  Portal Akun Keluarga
                </h2>
                <p className="mt-1.5 text-sm text-ink-muted">
                  Mutaba&apos;ah &amp; Tahfidz · {DEFAULT_SCHOOL_NAME}
                </p>
              </div>

              {errors.form && (
                <div
                  role="alert"
                  className="rounded-[var(--fig-radius-lg)] border border-islamic-coral/50 bg-[var(--fig-status-danger-bg)] px-4 py-3 text-sm text-[var(--fig-status-danger-fg)] leading-relaxed"
                >
                  {errors.form}
                </div>
              )}

              <button
                type="button"
                disabled={loading || !isOnline}
                onClick={() => void handleGoogleLogin('family')}
                className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--fig-shadow-xs)] hover:bg-brand-700 disabled:opacity-60 transition-colors"
              >
                <svg className="h-4 w-4 rounded-full bg-white p-0.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {loading ? 'Memproses...' : 'Masuk dengan Google (Wali Murid)'}
              </button>

              <div className="rounded-[var(--fig-radius-lg)] border border-line bg-surface-muted p-4 space-y-2 text-xs text-ink leading-relaxed">
                <p className="font-bold text-ink">Cara Masuk Orang Tua / Wali:</p>
                <ol className="list-decimal pl-4 space-y-1 text-ink-muted">
                  <li>
                    Pastikan <strong className="text-ink">Email Google Anda</strong> sudah
                    didaftarkan oleh Admin sekolah pada menu{' '}
                    <strong className="text-ink">Akun Keluarga</strong>.
                  </li>
                  <li>
                    Klik tombol <strong className="text-ink">Masuk dengan Google</strong> di atas
                    untuk membuka seluruh anak yang terhubung tanpa login ulang.
                  </li>
                  <li>
                    Data hanya menampilkan pemantauan rumah anak Anda sendiri (tanpa nilai
                    akademik atau data siswa lain).
                  </li>
                </ol>
              </div>

              <div className="rounded-[var(--fig-radius-lg)] border border-brand-200 bg-brand-100/60 p-3.5 text-[11px] text-brand-900 leading-relaxed">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-brand-700 shrink-0 mt-0.5" />
                  <p>
                    Akses diamankan oleh verifikasi Google &amp; aturan database sekolah. Bagi wali
                    tanpa akun Google, jalur <strong>Kartu Mutaba&apos;ah Cetak</strong> tetap
                    dapat digunakan.
                  </p>
                </div>
              </div>

              {!isOnline && (
                <p className="rounded-[var(--fig-radius-lg)] border border-amber-200 bg-islamic-cream px-3.5 py-2.5 text-xs text-[var(--fig-status-warning-fg)] leading-relaxed">
                  Perangkat sedang offline. Login awal memerlukan koneksi internet.
                </p>
              )}

              <button
                type="button"
                onClick={() => setAuthPortal('school')}
                className="min-h-[44px] w-full rounded-lg border border-line-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface-muted transition-colors"
              >
                Kembali ke Login Guru / Admin
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                {mode !== 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-800 transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kembali ke halaman masuk
                  </button>
                )}
                <h2 className="text-2xl font-bold tracking-tight text-ink">
                  {mode === 'login' && 'Masuk ke Akun'}
                  {mode === 'register' && 'Daftar Akun Baru'}
                  {mode === 'reset' && 'Reset Kata Sandi'}
                </h2>
                <p className="mt-1.5 text-sm text-ink-muted">
                  {mode === 'login' && `${DEFAULT_SCHOOL_NAME} · ${DEFAULT_SCHOOL_NPSN}`}
                  {mode === 'register' &&
                    'Akun baru berstatus menunggu aktivasi admin sekolah.'}
                  {mode === 'reset' &&
                    'Kami akan mengirimkan tautan pemulihan melalui Firebase.'}
                </p>
              </div>

              {errors.form && (
                <div
                  role="alert"
                  className="mb-4 rounded-[var(--fig-radius-lg)] border border-islamic-coral/50 bg-[var(--fig-status-danger-bg)] px-4 py-3 text-sm text-[var(--fig-status-danger-fg)] leading-relaxed"
                >
                  {errors.form}
                </div>
              )}

              {resetSent && mode === 'reset' && (
                <div
                  role="status"
                  className="mb-4 rounded-[var(--fig-radius-lg)] border border-brand-200 bg-brand-100/70 px-4 py-3 text-sm text-brand-900"
                >
                  Tautan reset kata sandi telah dikirim ke{' '}
                  <span className="font-semibold">{email}</span>. Silakan periksa kotak masuk atau
                  folder spam Anda.
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-sm font-medium text-ink mb-1.5">
                      Nama Lengkap
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Contoh: Ust. Ahmad Fauzi, S.Pd.I"
                      className="min-h-[44px] w-full rounded-lg border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand-600 focus:outline-none transition-colors"
                    />
                    {errors.displayName && (
                      <p className="mt-1 text-xs text-[var(--fig-status-danger-fg)]">
                        {errors.displayName}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-sm font-medium text-ink mb-1.5">
                    Alamat Email
                  </label>
                  <div className="relative">
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@sekolah.sch.id"
                      className="min-h-[44px] w-full rounded-lg border border-line-strong bg-surface pl-3.5 pr-10 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand-600 focus:outline-none transition-colors"
                    />
                    <Mail className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  </div>
                  {errors.email && (
                    <p className="mt-1 text-xs text-[var(--fig-status-danger-fg)]">{errors.email}</p>
                  )}
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-password" className="block text-sm font-medium text-ink">
                        Kata Sandi
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-xs font-semibold text-brand-700 hover:text-brand-800 transition-colors"
                        >
                          Lupa kata sandi?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="min-h-[44px] w-full rounded-lg border border-line-strong bg-surface pl-3.5 pr-11 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand-600 focus:outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-md text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {errors.password && (
                      <p className="mt-1 text-xs text-[var(--fig-status-danger-fg)]">
                        {errors.password}
                      </p>
                    )}
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-confirm"
                      className="block text-sm font-medium text-ink mb-1.5"
                    >
                      Konfirmasi Kata Sandi
                    </label>
                    <input
                      id="auth-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      className="min-h-[44px] w-full rounded-lg border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand-600 focus:outline-none transition-colors"
                    />
                    {errors.confirmPassword && (
                      <p className="mt-1 text-xs text-[var(--fig-status-danger-fg)]">
                        {errors.confirmPassword}
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || !isOnline}
                  className="min-h-[44px] w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--fig-shadow-xs)] hover:bg-brand-700 disabled:opacity-60 transition-colors"
                >
                  {loading
                    ? 'Memproses...'
                    : mode === 'login'
                    ? 'Masuk'
                    : mode === 'register'
                    ? 'Buat Akun'
                    : 'Kirim Tautan Reset'}
                </button>
              </form>

              {mode === 'login' && (
                <>
                  <div className="my-5 flex items-center gap-3 text-xs text-ink-muted">
                    <div className="h-px flex-1 bg-line" />
                    <span>atau</span>
                    <div className="h-px flex-1 bg-line" />
                  </div>

                  <button
                    type="button"
                    disabled={loading || !isOnline}
                    onClick={() => void handleGoogleLogin('school')}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-line-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-50 hover:border-brand-300 disabled:opacity-60 transition-colors"
                  >
                    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    Masuk dengan Google
                  </button>

                  <p className="mt-6 text-center text-sm text-ink-muted">
                    Belum memiliki akun?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="font-semibold text-brand-700 hover:text-brand-800 transition-colors"
                    >
                      Daftar
                    </button>
                  </p>
                </>
              )}

              {!isOnline && (
                <p className="mt-5 rounded-[var(--fig-radius-lg)] border border-amber-200 bg-islamic-cream px-3.5 py-2.5 text-xs text-[var(--fig-status-warning-fg)] leading-relaxed">
                  Perangkat sedang offline. Autentikasi awal memerlukan koneksi internet; sesi yang
                  sudah login tetap dapat membuka data dari cache lokal.
                </p>
              )}
            </>
          )}
        </div>

        <footer className="flex items-center justify-between gap-4 rounded-xl bg-surface/90 backdrop-blur-md border border-white/60 px-4 py-2.5 text-xs text-ink-muted shadow-sm">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-brand-600" />
            PAI &amp; Budi Pekerti
          </span>
          <span className="truncate">{DEFAULT_SCHOOL_NAME}</span>
        </footer>
      </main>
    </div>
  );
}
