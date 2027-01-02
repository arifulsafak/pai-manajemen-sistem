import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookCheck,
  BookMarked,
  BookOpen,
  Calendar,
  CalendarRange,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  HeartHandshake,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  School as SchoolIcon,
  Settings,
  Shield,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useAuth } from '../context/AuthContext';
import { useAcademicYears } from '../context/AcademicYearContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { DEFAULT_SCHOOL_NAME, DEFAULT_SCHOOL_NPSN } from '../utils/constants';
import type { AppRoute } from '../types';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Dashboard',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Akademik',
    items: [
      { id: 'students', label: 'Peserta Didik', icon: Users },
      { id: 'curriculum', label: 'Kurikulum & TP', icon: BookOpen },
      { id: 'planning', label: 'Perencanaan', icon: Calendar },
      { id: 'attendance', label: 'Absensi Siswa', icon: UserCheck },
      { id: 'journals', label: 'Jurnal Mengajar', icon: FileText },
      { id: 'assessments', label: 'Asesmen & Nilai', icon: ClipboardCheck },
      { id: 'gradebook', label: 'Gradebook & Impor', icon: FileSpreadsheet },
      { id: 'attitude', label: 'Penilaian Sikap', icon: HeartHandshake },
      { id: 'analysis', label: 'Analisis Hasil', icon: BarChart3 },
    ],
  },
  {
    title: "Al-Qur'an & Karakter",
    items: [
      { id: 'tahfidz', label: 'Tahfidz Digital', icon: BookMarked },
      { id: 'mutabaah', label: "Mutaba'ah Digital", icon: BookCheck },
    ],
  },
  {
    title: 'Laporan & Arsip',
    items: [
      { id: 'integrated-reports', label: 'Rapor Terpadu PAI', icon: FileText },
      { id: 'reports', label: 'Laporan & Cetak', icon: Activity },
      { id: 'administration', label: 'Administrasi & Arsip', icon: FolderArchive },
    ],
  },
  {
    title: 'Pengaturan',
    items: [
      { id: 'academic-years', label: 'Tahun Ajaran', icon: CalendarRange },
      { id: 'sync-queue', label: 'Sinkronisasi', icon: RefreshCw },
      { id: 'audit-logs', label: 'Audit Log', icon: History },
      { id: 'settings-school', label: 'Identitas Sekolah', icon: SchoolIcon },
      { id: 'settings-users', label: 'Pengguna & Akses', icon: Shield, adminOnly: true },
    ],
  },
];

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  pendingSyncCount: number;
  failedSyncCount: number;
  pendingTaskCount: number;
  children: React.ReactNode;
}

export function AppShell({
  activeRoute,
  onNavigate,
  pendingSyncCount,
  failedSyncCount,
  pendingTaskCount,
  children,
}: AppShellProps) {
  const { profile, school, logout } = useAuth();
  const { academicYears, selectedYear, selectYear } = useAcademicYears();
  const { isOnline } = useOnlineStatus();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = profile?.role === 'admin';
  const totalAlerts = pendingTaskCount + failedSyncCount + (!isOnline ? 1 : 0);

  const activeMeta = useMemo(() => {
    for (const group of NAV_GROUPS) {
      const found = group.items.find((item) => item.id === activeRoute);
      if (found) return { groupTitle: group.title, label: found.label };
    }
    return { groupTitle: 'Dashboard', label: 'Dashboard' };
  }, [activeRoute]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setNotifOpen(false);
      }
    }
    function onClickOutside(e: MouseEvent) {
      if (notifOpen && notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, [notifOpen]);

  function handleSelectRoute(route: AppRoute) {
    onNavigate(route);
    setMobileOpen(false);
  }

  function renderSidebar(collapsed: boolean, isMobile: boolean) {
    return (
      <div className="flex h-full flex-col bg-brand-900 text-white border-r border-brand-950/40">
        {/* Brand header */}
        <div
          className={`flex items-center border-b border-white/10 ${
            collapsed && !isMobile
              ? 'flex-col justify-center gap-2 px-2 py-4'
              : 'justify-between gap-2 px-4 py-4'
          }`}
        >
          <div
            className={`flex items-center min-w-0 ${
              collapsed && !isMobile ? 'justify-center' : 'gap-3'
            }`}
          >
            <BrandMark className="h-9 w-9 shrink-0" variant="light" />
            {(!collapsed || isMobile) && (
              <div className="min-w-0">
                <p className="font-display text-sm font-bold leading-tight text-white truncate">
                  PAI Management System
                </p>
                <p className="mt-0.5 text-[11px] text-brand-100/80 truncate">
                  {school?.name || DEFAULT_SCHOOL_NAME}
                </p>
              </div>
            )}
          </div>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup menu navigasi"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-brand-100 hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-brand-300"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              aria-expanded={!collapsed}
              title={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-brand-100/80 hover:bg-white/10 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-brand-300"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav
          aria-label="Navigasi utama"
          className={`flex-1 overflow-y-auto py-4 space-y-5 ${
            collapsed && !isMobile ? 'px-2' : 'px-3'
          }`}
        >
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => !item.adminOnly || isAdmin);
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.title}>
                {!collapsed || isMobile ? (
                  <p className="px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-brand-200/70">
                    {group.title}
                  </p>
                ) : (
                  <div className="mx-auto mb-2 h-px w-8 bg-white/15" aria-hidden="true" />
                )}
                <ul className="space-y-1">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeRoute === item.id;
                    const syncBadge =
                      item.id === 'sync-queue' && (pendingSyncCount > 0 || failedSyncCount > 0)
                        ? pendingSyncCount + failedSyncCount
                        : 0;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectRoute(item.id)}
                          aria-current={active ? 'page' : undefined}
                          title={collapsed && !isMobile ? item.label : undefined}
                          className={`group flex w-full items-center rounded-lg text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand-300 ${
                            isMobile ? 'min-h-[44px]' : 'min-h-[38px]'
                          } ${
                            collapsed && !isMobile
                              ? 'justify-center px-2 py-2'
                              : 'justify-between gap-2 px-3 py-2'
                          } ${
                            active
                              ? 'bg-brand-600 text-white shadow-[var(--fig-shadow-xs)] ring-1 ring-brand-400/35'
                              : 'text-brand-50/85 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <span
                            className={`flex items-center min-w-0 ${
                              collapsed && !isMobile ? 'justify-center' : 'gap-2.5'
                            }`}
                          >
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                active
                                  ? 'text-white'
                                  : 'text-brand-200/80 group-hover:text-white'
                              }`}
                            />
                            {(!collapsed || isMobile) && (
                              <span className="truncate">{item.label}</span>
                            )}
                          </span>
                          {(!collapsed || isMobile) && syncBadge > 0 && (
                            <span className="font-mono text-[11px] font-semibold tabular-nums text-islamic-cream shrink-0">
                              {syncBadge}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="border-t border-white/10 p-3 space-y-2.5 bg-brand-950/35">
          {(!collapsed || isMobile) && (
            <div className="px-2">
              <p className="text-xs font-semibold text-white truncate">
                {profile?.displayName || 'Pengguna'}
              </p>
              <p className="mt-0.5 text-[11px] text-brand-100/75 truncate">
                {profile?.role === 'admin' ? 'Administrator' : 'Guru PAI'} · NPSN{' '}
                {school?.npsn || DEFAULT_SCHOOL_NPSN}
              </p>
            </div>
          )}
          <div
            className={`flex gap-2 ${
              collapsed && !isMobile ? 'flex-col items-center' : 'items-center'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelectRoute('settings-school')}
              title={collapsed && !isMobile ? 'Profil & Identitas Sekolah' : undefined}
              className={`flex items-center justify-center gap-1.5 rounded-lg bg-white/10 text-xs font-medium text-white hover:bg-white/20 transition-colors focus-visible:outline-2 focus-visible:outline-brand-300 ${
                collapsed && !isMobile
                  ? 'h-10 w-10'
                  : `flex-1 px-3 ${isMobile ? 'min-h-[44px]' : 'py-2'}`
              }`}
            >
              <Settings className="h-3.5 w-3.5 shrink-0" />
              {(!collapsed || isMobile) && <span>Profil</span>}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              title={collapsed && !isMobile ? 'Keluar' : undefined}
              className={`flex items-center justify-center gap-1.5 rounded-lg bg-white/10 text-xs font-medium text-white hover:bg-islamic-coral/90 hover:text-brand-950 transition-colors focus-visible:outline-2 focus-visible:outline-brand-300 ${
                collapsed && !isMobile
                  ? 'h-10 w-10'
                  : `flex-1 px-3 ${isMobile ? 'min-h-[44px]' : 'py-2'}`
              }`}
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              {(!collapsed || isMobile) && <span>Keluar</span>}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex bg-canvas text-ink overflow-x-clip">
      {/* Decorative Islamic geometric background (hidden when printing) */}
      <div className="print:hidden pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <img
          src="/assets/aistudio/_Pngtree_islamic_geometric_patterns_and_moon_20523091_79c2a158.jpg"
          alt=""
          className="h-full w-full object-cover object-right-top"
        />
        <div className="absolute inset-0 bg-canvas/25" />
      </div>

      {/* Desktop collapsible sidebar */}
      <aside
        className={`relative z-10 hidden lg:block print:hidden shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[76px]' : 'w-[264px]'
        }`}
      >
        {renderSidebar(sidebarCollapsed, false)}
      </aside>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div
            className="fixed inset-0 bg-brand-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-[var(--fig-shadow-lg)]">
            {renderSidebar(false, true)}
          </aside>
        </div>
      )}

      {/* Main workspace column */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        <header className="print:hidden sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-surface/90 backdrop-blur-md px-4 sm:px-6 h-16 shadow-[var(--fig-shadow-xs)]">
          {/* Left zone: Mobile menu + Breadcrumb / Active Page */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileOpen}
              className="lg:hidden inline-flex h-11 w-11 -ml-1.5 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-brand-100 hover:text-brand-800 transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0 flex flex-col justify-center">
              <div className="hidden sm:flex items-center gap-1 text-[11px] font-medium text-ink-muted truncate">
                <span>{activeMeta.groupTitle}</span>
                <ChevronRight className="h-3 w-3 text-line-strong shrink-0" aria-hidden="true" />
                <span className="text-brand-700 font-semibold truncate">{activeMeta.label}</span>
              </div>
              <p className="sm:hidden font-display text-sm font-bold text-ink truncate">
                {activeMeta.label}
              </p>
              <div className="hidden sm:flex items-center gap-2">
                <label htmlFor="global-academic-year" className="sr-only">
                  Pilih Tahun Ajaran
                </label>
                <select
                  id="global-academic-year"
                  value={selectedYear?.id || ''}
                  onChange={(e) => selectYear(e.target.value)}
                  disabled={academicYears.length === 0}
                  className="max-w-[260px] rounded-md border border-line bg-surface-muted px-2 py-0.5 text-xs font-semibold text-ink hover:border-brand-300 focus:border-brand-600 focus:outline-none disabled:text-ink-muted transition-colors"
                >
                  {academicYears.length === 0 ? (
                    <option value="">Belum ada tahun ajaran</option>
                  ) : (
                    academicYears.map((yr) => (
                      <option key={yr.id} value={yr.id}>
                        TA {yr.name} · {yr.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'}
                        {yr.isActive ? ' (Aktif)' : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* Right zone: PWA, Connectivity, Notifications, Profile & Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => onNavigate('sync-queue')}
              className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-brand-50 hover:border-brand-200 transition-colors whitespace-nowrap shrink-0"
              title="Lihat status koneksi dan antrean sinkronisasi"
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-brand-600 shrink-0" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-[var(--fig-status-warning-fg)] shrink-0" />
              )}
              <span className="hidden md:inline">{isOnline ? 'Online' : 'Offline'}</span>
              {(pendingSyncCount > 0 || failedSyncCount > 0) && (
                <span className="font-mono tabular-nums text-[var(--fig-status-warning-fg)]">
                  · {pendingSyncCount + failedSyncCount}
                </span>
              )}
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifikasi dan pengingat"
                aria-expanded={notifOpen}
                className="relative inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-brand-50 hover:border-brand-200 hover:text-brand-800 transition-colors"
              >
                <Bell className="h-4 w-4" />
                {totalAlerts > 0 && (
                  <span className="sr-only">{totalAlerts} pengingat aktif</span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-[var(--fig-radius-xl)] border border-line bg-surface p-4 shadow-[var(--fig-shadow-md)] z-40">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-bold text-ink">Ringkasan Pengingat</p>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="rounded px-2 py-1 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="space-y-2 text-xs text-ink">
                    {!isOnline && (
                      <div className="rounded-lg border border-amber-200/80 bg-islamic-cream px-3 py-2 text-[var(--fig-status-warning-fg)]">
                        Perangkat sedang offline. Perubahan disimpan ke antrean lokal.
                      </div>
                    )}
                    {failedSyncCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onNavigate('sync-queue');
                        }}
                        className="w-full text-left rounded-lg border border-islamic-coral/40 bg-[var(--fig-status-danger-bg)] px-3 py-2 text-[var(--fig-status-danger-fg)] hover:opacity-90 transition-opacity"
                      >
                        {failedSyncCount} transaksi gagal sinkronisasi. Ketuk untuk meninjau.
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('dashboard');
                      }}
                      className="w-full text-left rounded-lg border border-line bg-surface-muted px-3 py-2 text-ink hover:bg-brand-50 hover:border-brand-200 transition-colors"
                    >
                      {pendingTaskCount > 0
                        ? `${pendingTaskCount} tugas administrasi belum selesai.`
                        : 'Semua tugas administrasi saat ini selesai.'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="hidden md:flex items-center gap-2.5 pl-2 border-l border-line">
              <div className="flex flex-col items-end leading-tight max-w-[150px]">
                <span className="text-xs font-bold text-ink truncate w-full text-right">
                  {profile?.displayName}
                </span>
                <span className="text-[11px] text-ink-muted">
                  {profile?.role === 'admin' ? 'Admin' : 'Guru PAI'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Keluar dari aplikasi"
                title="Keluar"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:border-islamic-coral/50 hover:bg-[var(--fig-status-danger-bg)] hover:text-[var(--fig-status-danger-fg)] transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Mobile academic year selector bar */}
        <div className="sm:hidden print:hidden border-b border-line bg-surface px-4 py-2">
          <label htmlFor="mobile-academic-year" className="sr-only">
            Pilih Tahun Ajaran
          </label>
          <select
            id="mobile-academic-year"
            value={selectedYear?.id || ''}
            onChange={(e) => selectYear(e.target.value)}
            disabled={academicYears.length === 0}
            className="w-full min-h-[40px] rounded-lg border border-line bg-surface-muted px-3 py-1.5 text-xs font-semibold text-ink focus:border-brand-600 focus:outline-none disabled:text-ink-muted"
          >
            {academicYears.length === 0 ? (
              <option value="">Belum ada tahun ajaran</option>
            ) : (
              academicYears.map((yr) => (
                <option key={yr.id} value={yr.id}>
                  TA {yr.name} · {yr.activeSemester === 'ganjil' ? 'Ganjil' : 'Genap'}
                  {yr.isActive ? ' (Aktif)' : ''}
                </option>
              ))
            )}
          </select>
        </div>

        {!isOnline && (
          <div
            role="alert"
            className="print:hidden bg-islamic-cream border-b border-amber-200 px-4 sm:px-6 py-2 text-xs font-medium text-[var(--fig-status-warning-fg)]"
          >
            Anda sedang bekerja dalam mode offline. Data yang pernah dimuat tetap dapat dibuka, dan
            perubahan baru masuk ke antrean sinkronisasi lokal.
          </div>
        )}

        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
