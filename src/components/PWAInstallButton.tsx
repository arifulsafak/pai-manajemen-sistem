import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-100 px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-200/70 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-brand-600"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">Pasang Aplikasi</span>
        <span className="sm:hidden">Pasang</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-brand-100 hover:border-brand-300 hover:text-brand-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-brand-600"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">Pasang iOS</span>
          <span className="sm:hidden">Pasang</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-brand-950/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-guide-title"
          >
            <div
              className="fixed inset-0"
              onClick={() => setShowIOSGuide(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-sm rounded-[var(--fig-radius-2xl)] border border-line bg-surface p-6 shadow-[var(--fig-shadow-lg)]">
              <h3 id="ios-install-guide-title" className="text-base font-bold text-ink">
                Pasang di iPhone / iPad
              </h3>
              <p className="mt-2 text-sm text-ink-muted leading-relaxed">
                1. Ketuk tombol <strong className="text-ink">Bagikan (Share)</strong> pada
                bilah Safari.
                <br />
                2. Gulir ke bawah lalu pilih{' '}
                <strong className="text-ink">Tambahkan ke Layar Utama</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-lg bg-brand-600 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-brand-600"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
