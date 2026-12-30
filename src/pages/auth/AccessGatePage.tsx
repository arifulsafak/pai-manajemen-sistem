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
    <div className="min-h-screen bg-[#f4f7f6] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">
        <div className="flex justify-center mb-5">
          <BrandMark className="h-11 w-11" variant="dark" />
        </div>

        <div
          className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${
            reason === 'unverified'
              ? 'bg-blue-50 text-[#2563eb]'
              : 'bg-amber-50 text-[#d97706]'
          }`}
        >
          {reason === 'unverified' ? (
            <MailCheck className="h-6 w-6" />
          ) : (
            <ShieldAlert className="h-6 w-6" />
          )}
        </div>

        <h1 className="text-xl font-bold text-slate-900">
          {reason === 'unverified'
            ? 'Verifikasi Email Diperlukan'
            : 'Akun Menunggu Aktivasi'}
        </h1>

        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
          {reason === 'unverified' ? (
            <>
              Kami perlu memverifikasi alamat <strong className="text-slate-900">{user?.email}</strong>{' '}
              sebelum membuka data {DEFAULT_SCHOOL_NAME}. Buka tautan verifikasi di email Anda lalu tekan tombol cek ulang.
            </>
          ) : (
            <>
              Akun <strong className="text-slate-900">{user?.email}</strong> saat ini berstatus nonaktif.
              Hubungi administrator sekolah untuk mengaktifkan peran Guru atau Admin sebelum mengakses aplikasi.
            </>
          )}
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          {reason === 'unverified' && (
            <button
              type="button"
              disabled={loading}
              onClick={handleResend}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-toska-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-toska-700 disabled:opacity-60 transition-colors"
            >
              Kirim Ulang Email Verifikasi
            </button>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshSession()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            Periksa Ulang Status
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void logout()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );
}
