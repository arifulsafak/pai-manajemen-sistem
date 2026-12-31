import { MailCheck, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DEFAULT_SCHOOL_NAME } from '../../utils/constants';

export function AccessGatePage({ reason }: { reason: 'unverified' | 'inactive' }) {
  const { user, resendVerificationEmail, refreshSession, logout, loading } = useAuth();
  const { showToast } = useToast();

  async function handleResend() {
    try {
      await resendVerificationEmail();
      showToast({
        type: 'success',
        title: 'Email verifikasi dikirim',
        description: `Periksa kotak masuk ${user?.email || 'Anda'}.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Gagal mengirim verifikasi',
        description: err instanceof Error ? err.message : 'Coba beberapa saat lagi.',
      });
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-5 sm:p-6">
      <div className="w-full max-w-md rounded-[var(--fig-radius-2xl)] border border-line bg-surface p-6 sm:p-8 shadow-[var(--fig-shadow-md)] text-center">
        <div className="flex flex-col items-center gap-2 mb-6">
          <BrandMark className="h-12 w-12" variant="dark" />
          <p className="font-display text-xs font-semibold text-ink-muted">
            PAI Management System · {DEFAULT_SCHOOL_NAME}
          </p>
        </div>

        <div
          className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border ${
            reason === 'unverified'
              ? 'bg-islamic-blue border-blue-200/80 text-[var(--fig-status-info-fg)]'
              : 'bg-islamic-cream border-amber-200/80 text-[var(--fig-status-warning-fg)]'
          }`}
        >
          {reason === 'unverified' ? (
            <MailCheck className="h-6 w-6" />
          ) : (
            <ShieldAlert className="h-6 w-6" />
          )}
        </div>

        <h1 className="font-display text-xl font-bold text-ink">
          {reason === 'unverified'
            ? 'Verifikasi Email Diperlukan'
            : 'Akun Menunggu Aktivasi'}
        </h1>

        <p className="mt-2.5 text-sm text-ink-muted leading-relaxed">
          {reason === 'unverified' ? (
            <>
              Kami perlu memverifikasi alamat email Anda sebelum membuka data{' '}
              {DEFAULT_SCHOOL_NAME}. Buka tautan verifikasi yang dikirim ke kotak masuk lalu tekan
              tombol periksa ulang.
            </>
          ) : (
            <>
              Akun Anda saat ini belum diaktifkan untuk mengakses aplikasi sekolah. Hubungi
              administrator {DEFAULT_SCHOOL_NAME} untuk mengaktifkan peran Guru atau Admin.
            </>
          )}
        </p>

        {user?.email && (
          <div className="mt-4 rounded-lg border border-line bg-surface-muted px-3.5 py-2.5 text-xs text-ink-muted">
            Sesi aktif:{' '}
            <span className="font-semibold text-ink break-all">{user.email}</span>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {reason === 'unverified' && (
            <button
              type="button"
              disabled={loading}
              onClick={handleResend}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-[var(--fig-shadow-xs)] hover:bg-brand-700 disabled:opacity-60 transition-colors"
            >
              Kirim Ulang Email Verifikasi
            </button>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshSession()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-50 hover:border-brand-300 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className="h-4 w-4 shrink-0" />
            Periksa Ulang Status
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void logout()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink disabled:opacity-60 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );
}
