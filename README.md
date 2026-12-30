# PAI Management System — SDN 3 Genteng Wetan (NPSN 20525366)

Aplikasi manajemen akademik Pendidikan Agama Islam dan Budi Pekerti untuk jenjang Sekolah Dasar (Kelas I–VI), dibangun dengan arsitektur bertahap (**Tahap 1 — Fondasi**).

## Status Tahap 1
Fitur yang **aktif & terhubung ke Firebase**:
- Autentikasi Firebase (Google Sign-In siap pakai; Email/Password & Reset Password siap setelah diaktifkan di Firebase Console).
- Profil pengguna & hak akses (`userProfiles/{uid}`) dengan peran `admin` dan `guru`, proteksi akun belum terverifikasi/nonaktif, dan larangan perubahan peran sendiri.
- Dashboard akademik utama dengan pengingat tugas administrasi (CRUD Firestore) dan ringkasan aktivitas terbaru.
- Manajemen Tahun Ajaran (tambah, edit, filter, pencarian, pagination, aktifkan periode/semester, arsipkan/pulihkan) + pemilih tahun ajaran global di topbar.
- Identitas Sekolah (`schools/sdn-3-genteng-wetan`) dan ekspor backup manual JSON.
- Audit log append-only (`schools/{schoolId}/auditLogs`).
- Mode Hybrid/Offline awal: Firestore persistent local cache + antrean transaksi IndexedDB (`pai_management_offline_db`) dengan deteksi status online/offline, UUID idempotensi, dan deteksi konflik `updatedAt`.
- Keamanan: `firestore.rules` dan `storage.rules` dengan prinsip default-deny.

## Catatan Penting Spark Plan (Gratis)
1. **Email/Password Auth**: Secara bawaan proyek yang baru diprovisioning mengaktifkan **Google Sign-In**. Untuk mengaktifkan login Email/Password dan Reset Password: buka **Firebase Console → Authentication → Sign-in method → Email/Password → Enable → Save**.
2. **Backup Terjadwal Otomatis**: Tidak tersedia pada paket gratis Spark Plan (memerlukan upgrade/Cloud Scheduler). Sebagai alternatif gratis, gunakan fitur **Unduh Backup JSON** pada halaman **Identitas Sekolah**.
3. **Firebase Storage**: Pada sebagian proyek baru, aktivasi Storage bucket membutuhkan penautan billing. `storage.rules` sudah disiapkan; fitur unggah file besar baru dipakai pada tahap lanjut.
4. **Firebase Admin SDK**: Tidak digunakan di frontend untuk menjaga keamanan.

## Perintah Pengembangan & Uji
```bash
npm install
npm run lint
npm run build
npx tsx --test src/utils/validators.test.ts src/utils/syncLogic.test.ts firestore.rules.test.ts
npx eslint DRAFT_firestore.rules
```

## Checklist Pengujian Tahap 1
- [ ] Login dengan Google menggunakan akun admin awal (`arifulsafak@gmail.com`).
- [ ] Verifikasi profil `userProfiles/{uid}` dan sekolah `schools/sdn-3-genteng-wetan` terbentuk otomatis.
- [ ] Tambahkan Tahun Ajaran baru (mis. `2025/2026`, Semester Ganjil, Kurikulum Merdeka) dan aktifkan.
- [ ] Tambahkan tugas administrasi dari Dashboard, tandai selesai, lalu hapus.
- [ ] Uji matikan koneksi (offline) pada DevTools → pastikan banner offline muncul dan transaksi masuk antrean Sinkronisasi.
- [ ] Aktifkan kembali koneksi → pastikan antrean tersinkronisasi otomatis.
- [ ] Uji akun non-admin mendaftar → harus diarahkan ke layar verifikasi email / menunggu aktivasi.
