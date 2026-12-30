import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  BookCheck,
  BookMarked,
  BookOpen,
  Calendar,
  CalendarRange,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  HeartHandshake,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  School as SchoolIcon,
  Settings,
  Shield,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
  Bell,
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
  stage?: string;
  adminOnly?: boolean;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Utama',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'academic-years', label: 'Tahun Ajaran', icon: CalendarRange },
      { id: 'students', label: 'Peserta Didik', icon: Users },
      { id: 'curriculum', label: 'Kurikulum & TP', icon: BookOpen },
      { id: 'planning', label: 'Perencanaan', icon: Calendar },
      { id: 'attendance', label: 'Absensi Siswa', icon: UserCheck },
      { id: 'journals', label: 'Jurnal Mengajar', icon: FileText },
      { id: 'assessments', label: 'Asesmen & Nilai', icon: ClipboardCheck },
      { id: 'gradebook', label: 'Gradebook & Impor', icon: FileSpreadsheet },
      { id: 'attitude', label: 'Penilaian Sikap', icon: HeartHandshake },
      { id: 'analysis', label: 'Analisis Hasil', icon: BarChart3 },
      { id: 'tahfidz', label: 'Tahfidz Digital', icon: BookMarked },
      { id: 'mutabaah', label: "Mutaba'ah Digital", icon: BookCheck },
      { id: 'administration', label: 'Administrasi & Arsip', icon: FolderArchive },
      { id: 'reports', label: 'Laporan & Cetak', icon: Activity },
      { id: 'integrated-reports', label: 'Rapor Terpadu PAI', icon: FileText },
    ],
  },
  {
    title: 'Sistem',
    items: [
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
  const [notifOpen, setNotifOpen] = useState(false);

  const isAdmin = profile?.role === 'admin';
  const totalAlerts = pendingTaskCount + failedSyncCount + (!isOnline ? 1 : 0);

  function handleSelectRoute(route: AppRoute) {
    onNavigate(route);
    setMobileOpen(false);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-toska-900 text-white">
      <div className="flex items-center justify-between px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark className="h-9 w-9 shrink-0" variant="light" />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-white truncate">
              PAI Management
            </p>
            <p className="text-[11px] text-toska-100/75 truncate">
              {school?.name || DEFAULT_SCHOOL_NAME}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Tutup menu navigasi"
          className="lg:hidden rounded-lg p-1.5 text-toska-100 hover:bg-white/10"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => !item.adminOnly || isAdmin);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              <p className="px-3 mb-2 text-[11px] font-medium text-toska-100/60">
                {group.title}
              </p>
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectRoute(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          active
                            ? 'bg-toska-600 text-white'
                            : 'text-toska-50/85 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.stage && (
                          <span className="text-[11px] font-mono text-toska-200/70 shrink-0">
                            {item.stage}
                          </span>
                        )}
                        {item.id === 'sync-queue' && (pendingSyncCount > 0 || failedSyncCount > 0) && (
                          <span className="text-[11px] font-mono tabular-nums text-amber-300 shrink-0">
                            {pendingSyncCount + failedSyncCount}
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

      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="px-2">
          <p className="text-xs font-semibold text-white truncate">
            {profile?.displayName || 'Pengguna'}
          </p>
          <p className="text-[11px] text-toska-100/70 truncate">
            {profile?.role === 'admin' ? 'Administrator' : 'Guru PAI'} · NPSN {school?.npsn || DEFAULT_SCHOOL_NPSN}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelectRoute('settings-school')}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 transition-colors"
          >
            <Settings className="h-3.5 w-3.5" />
            Profil
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-[#e16152]/90 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f4f7f6] text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block print:hidden w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="print:hidden sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6 h-16">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <label htmlFor="global-academic-year" className="sr-only">
                Pilih Tahun Ajaran
              </label>
              <select
                id="global-academic-year"
                value={selectedYear?.id || ''}
                onChange={(e) => selectYear(e.target.value)}
                disabled={academicYears.length === 0}
                className="max-w-[200px] sm:max-w-[260px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 focus:border-toska-600 focus:outline-none focus:ring-2 focus:ring-toska-600/20 disabled:text-slate-400"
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

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => onNavigate('sync-queue')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Lihat status koneksi dan antrean sinkronisasi"
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-toska-600" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-[#d97706]" />
              )}
              <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
              {(pendingSyncCount > 0 || failedSyncCount > 0) && (
                <span className="font-mono tabular-nums text-[#d97706]">
                  · {pendingSyncCount + failedSyncCount} antre
                </span>
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifikasi dan pengingat"
                className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <Bell className="h-4 w-4" />
                {totalAlerts > 0 && (
                  <span className="ml-1 sr-only">{totalAlerts} pengingat aktif</span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-4 shadow-lg z-40">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-semibold text-slate-900">Ringkasan Pengingat</p>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="space-y-2.5 text-xs text-slate-600">
                    {!isOnline && (
                      <div className="rounded-lg bg-amber-50 px-3 py-2 text-amber-800">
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
                        className="w-full text-left rounded-lg bg-red-50 px-3 py-2 text-[#c44536] hover:bg-red-100"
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
                      className="w-full text-left rounded-lg bg-slate-50 px-3 py-2 text-slate-700 hover:bg-slate-100"
                    >
                      {pendingTaskCount > 0
                        ? `${pendingTaskCount} tugas administrasi belum selesai.`
                        : 'Semua tugas administrasi saat ini selesai.'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="hidden md:flex flex-col items-end leading-tight max-w-[160px]">
              <span className="text-sm font-semibold text-slate-900 truncate w-full text-right">
                {profile?.displayName}
              </span>
              <span className="text-xs text-slate-500">
                {profile?.role === 'admin' ? 'Admin' : 'Guru PAI'}
              </span>
            </div>
          </div>
        </header>

        {!isOnline && (
          <div
            role="alert"
            className="print:hidden bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 text-xs font-medium text-amber-900 flex items-center justify-between gap-2"
          >
            <span>
              Anda sedang bekerja dalam mode offline. Data yang pernah dimuat tetap dapat dibuka, dan perubahan baru masuk ke antrean sinkronisasi lokal.
            </span>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
