# Design System & Panduan UI/UX — TAKTIS

Dokumen ini menjadi acuan tunggal gaya antarmuka (*design system*) aplikasi **TAKTIS** untuk menjaga konsistensi visual dan pengalaman pengguna di seluruh layar (**Login**, **Register**, **Praktikan**, **Asisten**, serta **Aslab**) pada **iOS**, **Android**, dan **Web**.

---

## 1. Palet Warna & Gradasi

Seluruh token warna dan gradasi didefinisikan terpusat pada [`src/constants/app-theme.ts`](../src/constants/app-theme.ts).

### 1.1 Warna Dasar & Permukaan
| Token | Nilai | Penggunaan |
| --- | --- | --- |
| `AppColors.background` | `rgba(191, 228, 255, 0.12)` | Latar belakang input/chip sekunder yang menyatu dengan gradasi halaman |
| `AppColors.surface` | `rgba(255, 255, 255, 0.58)` | Kartu standar di atas latar belakang gradasi halaman |
| `AppColors.modalSurface` | `#FFFFFF` | **Wajib solid** untuk popup, bottom sheet, fixed bottom bar, overlay di atas peta, dan kartu aksi mengambang |
| `AppColors.border` | `rgba(255, 255, 255, 0.82)` | Garis tepi kartu/input standar (`1px`) |
| `AppColors.overlay` | `rgba(22, 39, 75, 0.45)` | Backdrop gelap transparan di belakang popup dan bottom sheet |
| `AppColors.text` | `#16274B` | Teks utama, judul, nilai penting |
| `AppColors.textMuted` | `#546E95` | Teks sekunder, label metadata, placeholder |
| `AppColors.textOnPrimary` | `#FFFFFF` | Teks dan ikon di atas warna/gradasi solid |

### 1.2 Warna Semantik & Soft Surface
| Peran | Warna Utama | Soft Surface | Penggunaan |
| --- | --- | --- | --- |
| **Primer / Info** | `#658EFF` (`primaryDark`: `#526EDB`) | `#E2F1FF` / `#E7ECFF` | Aksi utama, tab aktif, identitas brand, status izin disetujui |
| **Sukses / Hadir** | `#14B8A6` | `#DDF5EC` | Presensi tepat waktu, status `Berlangsung`, status lunas, toast sukses |
| **Peringatan / Terlambat** | `#F59E0B` | `#FFF2D6` | Presensi terlambat, status `Belum Dibuka` / `Belum Tercatat`, izin `Menunggu Keputusan` |
| **Bahaya / Error** | `#FF2A61` | `#FCE4E9` | Aksi destruktif (hapus, tutup sesi, keluar, tolak izin), badge tunggakan denda, status `Tidak Hadir` / `Ditolak` |
| **Netral** | `#546E95` | `#E2F1FF` | Status `Selesai` (`closed`), label tidak aktif |

### 1.3 Gradasi Lintas Platform (`GradientFill`)
Untuk memastikan gradasi tampil identik di **iOS, Android, dan Web**, jangan hanya mengandalkan `experimental_backgroundImage` (yang diabaikan oleh `react-native-web`). Gunakan komponen [`GradientFill`](../src/components/GradientFill.tsx) berbasis `expo-linear-gradient` di dalam kontainer dengan `overflow: 'hidden'`.

| Varian | Warna Gradasi | Arah / Titik Henti | Penggunaan |
| --- | --- | --- | --- |
| `primary` | `#9B72FF` → `#658EFF` → `#51A7FF` | Diagonal `135°` (`0%`, `55%`, `100%`) | Tombol primer, Hero/Greeting card, FAB Scan QR / QR, pill tab navigasi aktif, filter chip aktif, lingkaran ikon info |
| `success` | `#34D399` → `#14B8A6` | Diagonal `135°` | Lingkaran checklist (`CheckCircleBadge`), tombol Setujui izin, progress bar toast sukses |
| `warning` | `#FBBF24` → `#F59E0B` | Diagonal `135°` | Lingkaran ikon terlambat (jam putih), badge/ikon peringatan, progress bar toast warning |
| `danger` | `#FF4D7A` → `#FF2A61` | Diagonal `135°` | Tombol bahaya (`AppButton variant="danger"`), tombol Keluar, tombol Tolak izin, badge jumlah tagihan/izin, progress bar toast error |
| `page` | `#BFE4FF` → `#E2F1FF` → `#C7E5FF` | Vertikal atas-ke-bawah (`0%`, `50%`, `100%`) | Latar belakang global seluruh halaman pada [`AppNavigator`](../src/navigation/AppNavigator.tsx) |

---

## 2. Tipografi & Aturan Penulisan Teks

### 2.1 Keluarga Font (`Plus Jakarta Sans`)
Seluruh komponen teks wajib mengimpor `AppText` dan `AppTextInput` dari [`src/components/app-text.tsx`](../src/components/app-text.tsx), yang memetakan `fontWeight` secara otomatis ke varian **Plus Jakarta Sans** (`200`–`800`).

| Gaya | Ukuran | Berat | Penggunaan |
| --- | --- | --- | --- |
| **Hero / Display** | `21px`–`28px` | `800` (*ExtraBold*) | Nama di kartu sapaan, total nominal tagihan |
| **Page Title** | `18px`–`20px` | `800` (*ExtraBold*) | Judul header (`RolePageHeader` / Stack Header), judul modal |
| **Section Title** | `16px`–`18px` | `800` (*ExtraBold*) | Judul bagian halaman (mis. *Praktikum Berikutnya*, *Aktivitas Terbaru*) |
| **Card Title** | `14px`–`16px` | `700`–`800` | Nama kelas, judul kartu sesi, judul notifikasi |
| **Body / Input** | `13px`–`14px` | `400`–`600` | Isi alasan izin, pesan feedback, teks input (`lineHeight` `19px`–`21px`) |
| **Meta / Caption** | `11px`–`12px` | `600`–`700` | Tanggal, waktu, NIM, label ringkasan |
| **Eyebrow / Badge** | `10px`–`11px` | `700`–`800` | Label atas sapaan (`Selamat Pagi!`), badge status, counter |

### 2.2 Aturan Konten & Copywriting (Clean UI)
1. **Tanpa jargon teknis:** Jangan menampilkan istilah internal seperti `backend`, `webhook`, `token`, `UID`, atau `Firebase` pada pesan untuk pengguna akhir.
2. **Toast ringkas:** Feedback sukses cukup menyatakan hasil aksi utama (mis. `Sesi dibuka. Praktikan sudah dapat melakukan presensi.`) tanpa menambahkan catatan pengiriman notifikasi internal kecuali terjadi kegagalan.
3. **Tanpa pemisah bullet (`•` / `·`):** Jangan menggabungkan dua informasi (mis. tanggal dan jam, atau nama dan kelas) dengan simbol `•` atau `·`. Pisahkan ke baris baru, susun kanan-kiri (`justifyContent: 'space-between'`), atau gunakan tanda koma/kurung seperlunya.
4. **Format waktu & bulan:**
   - Daftar aktivitas terbaru & riwayat kehadiran menggunakan singkatan bulan 3 huruf (`Jan`, `Feb`, ..., `Nov`, `Des`) melalui `formatDate(..., { shortMonth: true })` di [`src/utils/format.ts`](../src/utils/format.ts).
   - Identitas pengguna (praktikan, asisten, maupun aslab) selalu menggunakan label **`NIM`** (bukan `ID`).
   - Sapaan waktu diakhiri tanda seru: `Selamat Pagi!`, `Selamat Siang!`, `Selamat Sore!`, `Selamat Malam!`.
5. **Badge status bersih:** Badge status (`StatusBadge`, pill `Berlangsung`, status aktivitas) hanya menampilkan label teks tanpa dot/bullet di sampingnya.

---

## 3. Ikonografi

### 3.1 Standar Google Material Symbols (`AppIcon`)
Seluruh ikon menggunakan komponen [`AppIcon`](../src/components/AppIcon.tsx) (Google Material Symbols pada Android/Web dengan padanan SF Symbols pada iOS). **Dilarang** memakai emoji mentah (`🔒`, `⚠️`, `✅`, `🗓️`) atau karakter teks (`‹`, `›`, `×`, `✓`) sebagai pengganti ikon UI.

- **Penskalaan responsif otomatis:** `AppIcon` menyesuaikan ukuran dasar berdasarkan lebar layar (`useWindowDimensions`):
  - Layar kompak (`< 360px`): `0.9×` ukuran dasar (minimal `12px`).
  - Layar ponsel standar (`360px`–`599px`): `1.0×` ukuran dasar.
  - Layar lebar / tablet (`>= 600px`): `1.12×` ukuran dasar.

### 3.2 Ikon Lingkaran Berwarna (*Filled Circle Badges*)
Semua ikon berlatar lingkaran menggunakan `alignItems: 'center'`, `justifyContent: 'center'`, `overflow: 'hidden'`, serta ikon berwarna putih (`#FFFFFF`) agar kontras:
- **Checklist / Hadir:** Wajib memakai komponen bersama [`CheckCircleBadge`](../src/components/CheckCircleBadge.tsx) (lingkaran gradasi hijau `success` + ikon `check` putih).
- **Terlambat:** Lingkaran gradasi kuning `warning` + ikon `time` putih.
- **Izin / Info:** Lingkaran gradasi biru `primary` + ikon `permission` putih.
- **Ditolak / Bahaya:** Lingkaran gradasi merah `danger` + ikon `close`/`error` putih.
- **Teks di dalam lingkaran (avatar / badge angka):** Wajib memakai `textAlign: 'center'` dan `includeFontPadding: false` agar benar-benar berada di tengah secara vertikal dan horizontal di Android maupun iOS.

---

## 4. Komponen Inti

### 4.1 Tombol (`AppButton`)
Didefinisikan di [`src/components/AppButton.tsx`](../src/components/AppButton.tsx):
- Bentuk: `Radius.pill` (`999`), tinggi minimum `52px`, padding horizontal `20px`, animasi tekan `withSpring` (`scale: 0.97`).
- Varian:
  - `primary`: `GradientFill variant="primary"`, teks & ikon `#FFFFFF`.
  - `danger`: `GradientFill variant="danger"`, teks & ikon `#FFFFFF`.
  - `secondary`: background `AppColors.primarySoft`, teks & ikon `AppColors.primary`.
  - `ghost`: background transparan, border `1px` `AppColors.border`, teks `AppColors.text`.
- Pengaturan ikon: secara default ikon disimpulkan dari judul tombol; kirim `icon={null}` bila tombol tidak boleh menampilkan ikon (contoh: *Daftar Sekarang*, *Buka Sesi*, *Sudah Presensi*, *Kirim Pengajuan*).

### 4.2 Kartu (`Card`) & Search Bar
- **Radius:** `Radius.lg` (`24px`) untuk kartu daftar/informasi; `Radius.xl` (`28px`) untuk kartu hero/ringkasan/modal; `Radius.md` (`16px`) untuk input dan sub-kartu.
- **Bayangan (`CardShadow`):** `0px 8px 20px rgba(57, 113, 187, 0.12)`.
- **Search Bar:** Input pencarian wajib dibungkus kontainer berborder dengan ikon kaca pembesar (`AppIcon name="search"`) di sebelah kiri.
- **Kartu Aksi Mengambang / Fixed:** Tombol atau kartu yang melayang di atas konten/peta (mis. `Tagihan Denda`, overlay di atas Maps, tombol *Rekap Kehadiran* di sebelah FAB *Tambah Sesi*) wajib memakai latar putih solid (`#FFFFFF` / `AppColors.modalSurface`) dan `CardShadow` agar kontras.

### 4.3 Popup, Modal & Bottom Sheet
- **Popup Tengah (`AnimatedModal variant="popup"`):** Digunakan untuk dialog konfirmasi, hasil presensi (`AttendanceResultModal`), izin perangkat (`DevicePromptModal`), serta form dengan input teks (`PermissionRequestSheet`, `PermissionDecisionModal`) agar input tidak tertutup keyboard.
  - Kontainer: `AppColors.modalSurface` (`#FFFFFF`), `Radius.xl` (`28px`), lebar maksimum `380px`–`480px`.
  - Form izin praktikan & keputusan izin asisten memakai ikon close (`AppIcon name="close"`) di pojok kanan atas tanpa tombol *Batal* di bawah.
- **Bottom Sheet (`AnimatedModal variant="sheet"`):** Digunakan untuk lembar pilihan non-keyboard atau daftar panjang (detail lab di Maps, konfirmasi presensi, review bulk import). Memakai *drag handle* `#B8C6D9` (`44×5px`) di atas dan `borderTopLeftRadius` / `borderTopRightRadius` `Radius.xl`.

---

## 5. Layouting, Spacing & Navigasi

### 5.1 Skala Spacing (`Spacing`) & Lebar Konten
Dari [`src/constants/theme.ts`](../src/constants/theme.ts):
- `half`: `2px`, `one`: `4px`, `two`: `8px`, `three`: `16px`, `four`: `24px`, `five`: `32px`, `six`: `64px`.
- Lebar konten utama dibatasi `maxWidth: 720` (`760` untuk layar Aslab) dan `alignSelf: 'center'` agar tetap proporsional di tablet dan web.
- Halaman dengan tombol fixed/FAB di bagian bawah wajib memberi `paddingBottom` yang cukup (`104px`–`130px`) agar kartu terbawah dapat digulir penuh tanpa tertutup tombol.

### 5.2 Header & Bottom Navigation
- **Header Halaman Utama ([`RolePageHeader`](../src/components/RolePageHeader.tsx)):** Logo TAKTIS di sebelah kiri, judul halaman rata tengah (*center*), dan tombol kotak masuk notifikasi di sebelah kanan.
- **Header Halaman Stack ([`AppNavigator`](../src/navigation/AppNavigator.tsx)):** `headerTitleAlign: 'center'` pada seluruh layar stack dengan tombol kembali di kiri dan ikon notifikasi di kanan.
- **Bottom Navigation ([`RoleBottomNavigation`](../src/navigation/RoleBottomNavigation.tsx)):**
  - Bar putih solid (`AppColors.modalSurface`) dengan garis batas atas tipis (`rgba(22, 39, 75, 0.1)`).
  - Tab aktif ditandai pill rounded (`56×28px`, `Radius.pill`) bergradasi biru primer yang **meluncur ke kiri/kanan** (`withTiming` `260ms` `Easing.out(Easing.cubic)`) mengikuti tab aktif dengan ikon putih (`#FFFFFF`).

---

## 6. Animasi & Transisi

| Komponen | Mekanisme (`react-native-reanimated`) | Durasi & Kurva |
| --- | --- | --- |
| **Tab Pill Navigasi** | `translateX` mengikuti indeks tab aktif | `260ms`, `Easing.out(Easing.cubic)` |
| **Tombol (`AppButton` / `SessionCard`)** | `scale` saat ditekan (`0.97` / `0.985`) | `withSpring` (`damping: 14–16`, `stiffness: 260–300`) |
| **Popup (`ModalMotion variant="popup"`)** | `scale` `0.82 → 1` (masuk) / `1 → 0.82` (keluar) | `340ms` `Easing.out(cubic)` / `280ms` `Easing.in(cubic)` |
| **Bottom Sheet (`ModalMotion variant="sheet"`)** | `translateY` dari bawah layar | `380ms` `Easing.out(cubic)` / `320ms` `Easing.in(cubic)` |
| **Toast Feedback (`FeedbackToastProvider`)** | `translateX` masuk dari kanan + progress bar menyusut `5000ms` | Masuk `320ms`, keluar `280ms` |
| **Transisi Layar Stack** | `simple_push` / `slide_from_right` / `ios_from_right` | `560ms` |

---

## 7. Pola Spesifik Per Alur & Peran

### 7.1 Halaman Login & Register
- **Login ([`LoginScreen`](../src/screens/LoginScreen.tsx)):**
  - Header brand terpusat (`AuthBrandHeader`) di atas kartu form `maxWidth: 560`.
  - Input kata sandi memiliki ikon mata (`eye`/`eyeOff`) di sisi kanan dalam field.
  - Tombol *Daftar sebagai Praktikan* memakai ikon `person` dan *Daftar sebagai Asisten* memakai ikon `assistant` (`variant="secondary"`).
- **Register ([`RegisterScreen`](../src/screens/RegisterScreen.tsx)):**
  - Badge peran di atas kartu bertuliskan **`Role: Praktikan`** atau **`Role: Asisten`**.
  - Baik *Kata Sandi* maupun *Konfirmasi Kata Sandi* menempatkan ikon mata di dalam sisi kanan field.
  - Tombol *Daftar Sekarang* memakai varian `primary` tanpa ikon (`icon={null}`).
  - Tautan *Sudah punya akun? Masuk* berupa teks biru primer tanpa background atau border.

### 7.2 Alur Peran Praktikan
- **Beranda (`StudentHomeScreen`):**
  - Header `Beranda` (logo kiri, judul tengah, notif kanan) + kartu sapaan gradasi biru primer (`Selamat Pagi/Siang/Sore/Malam!`, nama, `NIM ...`).
  - Kartu **Tagihan Denda** berlatar putih solid (`modalSurface`) tanpa panah kanan, menampilkan jumlah tunggakan serta teks `Ketuk untuk lihat` di bawah keterangan tagihan, dan badge merah gradasi bila ada tunggakan.
  - *Aktivitas Terbaru* terurut dari waktu terbaru, bulan 3 huruf, dan ikon lingkaran filled bergradasi sesuai status (`CheckCircleBadge` hijau untuk hadir, kuning jam untuk terlambat/belum lunas, biru izin, merah ditolak).
- **Praktikum (`StudentPraktikumScreen`) & Riwayat Kehadiran (`StudentAttendanceHistoryScreen`):**
  - Daftar praktikum dilengkapi search bar berikon `search`.
  - *Ringkasan Kehadiran* hanya menampilkan 4 metrik angka (Hadir, Izin, Tidak Hadir, Persentase) tanpa nama/NIM/kelas.
  - Status keterlambatan yang dendanya belum dibayar (`status !== 'paid'`) ditampilkan sebagai `Belum Tercatat` / `Presensi belum tercatat` dan baru tercatat sebagai `Terlambat` berwarna kuning setelah denda lunas.
- **Presensi Lokasi, Scan QR & Tagihan Denda:**
  - Kamera Scan QR (`scan.tsx`) menempatkan tombol `close` terpusat di header kiri dan tombol flash (`flashOn`/`flashOff`) di header kanan.
  - Hasil presensi lokasi maupun QR memakai popup seragam [`AttendanceResultModal`](../src/components/AttendanceResultModal.tsx): *Presensi Berhasil* (lingkaran hijau checklist + tombol `Kembali ke Beranda`) atau *Kamu Terlambat!* (lingkaran kuning jam + nominal denda + tombol `Lihat Tagihan`).
  - Layar *Tagihan Denda* (`StudentFinesScreen`) memprioritaskan tagihan `Belum dibayar` di paling atas (lalu urut terbaru), menampilkan **nama kelas**, tanpa label `Dibuat`, dan meletakkan `Dibayar ...` di bawah nominal denda.

### 7.3 Alur Peran Asisten
- **Beranda (`AssistantDashboardScreen` & `AssistantHomeScreen`):**
  - Kartu sapaan gradasi biru primer menampilkan `NIM ...`.
  - *Sesi Hari Ini* diprioritaskan `Berlangsung` → `Belum Dibuka` → `Selesai` di paling bawah.
  - *Aktivitas Terbaru* terurut dari terbaru dengan judul ringkas (`{nama} hadir` / `{nama} terlambat`), tanpa NIM, dan singkatan bulan 3 huruf.
- **Praktikum, Detail Kelas & Kelola Sesi:**
  - Daftar praktikum dilengkapi search bar berikon `search`.
  - Pada halaman detail kelas, tombol *Rekap Kehadiran* di samping tombol *Tambah Sesi* berbentuk pill putih solid (`modalSurface`) tanpa border dan tanpa ikon.
  - Pada *Rekap Kelas* (`AssistantClassRecapScreen`), seluruh kartu pertemuan dapat langsung diketuk menuju rekap sesi tanpa link teks tambahan.
  - Pada *Kelola Sesi* (`AssistantSessionManagementScreen`), tombol *Buka Sesi* tidak memakai ikon, popup konfirmasi *Ya, tutup sesi* berwarna merah gradasi (`danger`), dan daftar presensi tidak menampilkan jarak/koordinat.
- **QR Presensi & Rekap Kehadiran (`AssistantQrScreen` & `AttendanceRecapScreen`):**
  - Halaman QR memiliki judul header `QR Presensi` tanpa judul duplikat di dalam konten.
  - *Rekap Kehadiran* memakai nama kelas sebagai judul, chip filter pill seragam (`Hadir`, `Terlambat`, `Izin`, `Lainnya`), search bar berikon `search`, kartu ringkasan jumlah sesuai filter aktif, dan daftar praktikan langsung di bawahnya tanpa label *Status Lainnya* maupun metadata jarak/radius.
- **Pengajuan Izin (`AssistantPermissionsScreen` & `PermissionDecisionModal`):**
  - Daftar izin terurut terbaru, kartu tanpa teks `Lihat detail` / `Tinjau ›`.
  - Popup keputusan izin (`PermissionDecisionModal`) tampil di tengah layar dengan tombol close (`×`) di kanan atas, tanpa badge `Menunggu Keputusan` saat status `pending`, serta dua tombol aksi (`Tolak` merah gradasi & `Setujui` hijau gradasi).
