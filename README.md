# TAKTIS — Sistem Presensi Praktikum Terintegrasi

![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?style=flat-square&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.88.1-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%26%20Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=black)
![Midtrans](https://img.shields.io/badge/Payment-Midtrans%20Sandbox-002855?style=flat-square)

**TAKTIS** adalah aplikasi mobile (Android/iOS) dan web berbasis **Expo (React Native)** serta **Firebase** untuk mengelola seluruh siklus presensi praktikum secara real-time. Aplikasi ini mendukung tiga peran pengguna (**Praktikan**, **Asisten**, dan **Aslab**) dengan validasi lokasi GPS dalam radius laboratorium, pemindaian QR Code, pengajuan izin dengan analisis sentimen lokal (EDOM), notifikasi push, serta pengelolaan dan pembayaran denda keterlambatan melalui Midtrans.

---

## Daftar Isi

- [Fitur Utama per Role](#fitur-utama-per-role)
- [Arsitektur & Tech Stack](#arsitektur--tech-stack)
- [Struktur Project](#struktur-project)
- [Skema Koleksi Firestore](#skema-koleksi-firestore)
- [Endpoint Backend API](#endpoint-backend-api)
- [Konfigurasi Environment](#konfigurasi-environment)
- [Akun Uji / Seed](#akun-uji--seed)
- [Menjalankan & Build Aplikasi](#menjalankan--build-aplikasi)
- [Design System](#design-system)

---

## Fitur Utama per Role

### 1. Praktikan (`/student/*`)
- **Beranda & Ringkasan**: Sapaan kontekstual, ringkasan kehadiran, sesi praktikum hari ini, aktivitas terbaru, serta kartu pintasan tagihan denda.
- **Praktikum & Jadwal**: Daftar kelas yang diikuti, detail pertemuan, dan status setiap sesi (`Terjadwal`, `Berlangsung`, `Selesai`).
- **Presensi GPS & QR Code**:
  - Pindai QR sesi (`/student/scan`) atau presensi dari detail sesi (`/student/attendance/[sessionId]`).
  - Validasi koordinat perangkat terhadap lokasi & radius laboratorium melalui backend.
  - Pencatatan otomatis status **Hadir** atau **Terlambat** (beserta perhitungan nominal denda jika melewati batas toleransi).
- **Pengajuan Izin (`/student/permissions`)**:
  - Mengirim pengajuan izin per sesi beserta alasan.
  - Analisis sentimen lokal menggunakan model **EDOM** (`positif`, `netral`, `negatif`) sebagai informasi pendukung (tidak menentukan keputusan otomatis).
- **Tagihan Denda & Pembayaran (`/student/fines`, `/student/payments`)**:
  - Daftar tagihan denda dengan prioritas tagihan belum dibayar di urutan teratas.
  - Pembayaran online melalui **Midtrans Snap** dan pelacakan status transaksi secara real-time.
- **Peta Laboratorium (`/maps`) & Riwayat (`/student/history`)**: Peta interaktif lokasi laboratorium beserta jadwal praktikum yang sedang berlangsung/terjadwal.

### 2. Asisten (`/assistant/*`)
- **Beranda & Jadwal Sesi (`/assistant/sessions`)**: Membuat, menjadwalkan, membuka, dan menutup sesi praktikum dengan pengaturan toleransi keterlambatan dan denda.
- **QR Presensi (`/assistant/qr`)**: Menampilkan QR Code sesi aktif untuk dipindai praktikan.
- **Rekap Kehadiran (`/assistant/recap`, `/assistant/class/[classId]/recap`)**: Memantau daftar kehadiran praktikan secara real-time dengan filter status (`Semua`, `Hadir`, `Terlambat`, `Izin`, `Belum Tercatat`).
- **Persetujuan Izin (`/assistant/permissions`)**: Meninjau alasan izin praktikan (beserta indikator sentimen lokal) dan memberikan keputusan **Setujui** atau **Tolak** dengan notifikasi otomatis.

### 3. Aslab / Asisten Laboratorium (`/aslab/*`)
- **Beranda (`/aslab`)**: Ringkasan jumlah laboratorium, kelas, praktikan, sesi berlangsung, riwayat aktivitas terbaru (maksimal 3 item dengan tautan lihat semua ke `/aslab/history`), kartu pintasan **Peta Laboratorium**, serta kartu **Riwayat Keuangan** berisi sub-ringkasan **Terbayar** & **Tertunda**.
- **Riwayat Keuangan (`/aslab/finance`)**: Detail transaksi pembayaran dan denda tertunda dengan filter periode (`Semua`, `Hari`, `Minggu`, `Bulan`).
- **Manajemen Kelas (`/aslab/classes`, `/aslab/class/[classId]`)**:
  - Daftar kelas lengkap dengan jumlah pertemuan, mata kuliah, tempat, jumlah asisten, dan jumlah praktikan.
  - Tambah kelas via FAB animasi (**Input Manual** atau **Impor CSV** dengan pratinjau staging) serta unduh template CSV.
  - Kelola anggota kelas (tambah satuan/CSV praktikan & asisten, pindah kelas antar anggota, edit detail kelas, dan hapus kelas 2 langkah).
- **Manajemen Laboratorium (`/aslab/labs`)**:
  - Daftar laboratorium dengan koordinat GPS, radius validasi, toleransi, dan nominal denda.
  - Tambah/ubah laboratorium (**Input Manual** dengan pengambilan GPS perangkat atau **Impor CSV**), unduh template CSV, serta konfirmasi hapus 2 langkah.

---

## Arsitektur & Tech Stack

| Lapisan | Teknologi |
| :--- | :--- |
| **Mobile & Web App** | Expo SDK 58, React Native `0.88.1`, React `19.3.0`, Expo Router, TypeScript `6.0` |
| **UI & Animasi** | `expo-linear-gradient`, `react-native-reanimated`, `expo-symbols`, `@expo-google-fonts/plus-jakarta-sans` |
| **Native Capabilities** | `expo-location`, `expo-camera`, `expo-notifications`, `expo-document-picker`, `expo-file-system`, `react-native-maps` |
| **Auth & Database** | Firebase Authentication, Cloud Firestore (real-time listeners & Security Rules) |
| **Backend Service** | Node.js, Express.js (`backend/`), Firebase Admin SDK |
| **Scheduled Push** | Firebase Cloud Functions (`functions/`) |
| **Payment Gateway** | Midtrans Snap & Webhook (`backend/`) |
| **AI / Sentimen Lokal** | Model sentimen EDOM (`ai/`) |
| **Build & Config** | EAS Build (`eas.json`), `expo-build-properties` (R8/ProGuard rules) |

---

## Struktur Project

```text
.
├── ai/                         # Model sentimen EDOM lokal untuk analisis alasan izin
├── assets/
│   ├── expo.icon/              # Metadata ikon Expo
│   └── images/                 # Aset logo, splash screen, dan adaptive icon (icon-TAKTIS.png)
├── backend/
│   ├── src/
│   │   ├── routes/             # Route Express (attendance, sessions, payments, notifications)
│   │   └── server.js           # Entrypoint Express API
│   └── .env.example            # Template environment backend
├── functions/
│   └── index.js                # Cloud Function terjadwal (notifyAttendanceGraceDeadlines)
├── scripts/
│   └── reset-project.js        # Utilitas reset template awal
├── src/
│   ├── app/                    # Routing Expo Router
│   │   ├── index.tsx           # Halaman Login
│   │   ├── register.tsx        # Registrasi Praktikan
│   │   ├── register-assistant.tsx # Registrasi Asisten
│   │   ├── maps.tsx            # Peta Laboratorium
│   │   ├── notifications.tsx   # Pusat Notifikasi
│   │   ├── student/            # Rute role Praktikan
│   │   ├── assistant/          # Rute role Asisten
│   │   └── aslab/              # Rute role Aslab
│   ├── components/             # Komponen UI reusable (AppButton, AppIcon, ExtendableFab, modals, dll.)
│   ├── constants/              # Design tokens (AppColors, Radius, Spacing, HeroGradient)
│   ├── context/                # Context providers (AuthContext, AslabDataContext)
│   ├── data/                   # Data statis & helper lokal
│   ├── hooks/                  # Custom hooks (use-network-status, dll.)
│   ├── navigation/             # Navigator & RoleBottomNavigation
│   ├── screens/                # Implementasi layar per role & fitur
│   ├── services/               # Layanan Firebase, lokasi, notifikasi, pembayaran, AI, lab, kelas
│   ├── types/                  # Kontrak tipe TypeScript bersama
│   └── utils/                  # Formatter tanggal/waktu & parser/downloader CSV
├── .env.example                # Template environment aplikasi Expo
├── app.config.js               # Dynamic Expo config (load .env.local, Maps key, google-services.json)
├── app.json                    # Konfigurasi Expo, plugin native, ikon, dan ProGuard rules
├── DESIGN.md                   # Dokumentasi lengkap Design System UI/UX
├── eas.json                    # Profil EAS Build (development, development-device, preview, production)
├── firebase.json               # Konfigurasi Firebase Functions & Firestore Rules
└── firestore.rules             # Aturan keamanan Firestore berbasis role
```

---

## Skema Koleksi Firestore

Seluruh koleksi berikut dilindungi oleh [firestore.rules](firestore.rules):

| Koleksi | Fungsi | Akses Tulis |
| :--- | :--- | :--- |
| `users` | Profil akun (`uid`, `name`, `email`, `identifier`, `role`, `pushTokens`) | Pemilik (`praktikan` / `asisten` saat register, atau update push token) |
| `labs` | Data laboratorium fisik, koordinat GPS, radius, toleransi & denda default | Khusus `aslab` |
| `classes` | Data kelas praktikum, relasi lab (`labId`/`labName`), dan daftar `assistantIds` | Khusus `aslab` |
| `classMembers` | Keanggotaan praktikan per kelas (`{classId}_{studentId}`) | Khusus `aslab` |
| `sessions` | Jadwal & status sesi praktikum (`scheduled`, `open`, `closed`) | `aslab` atau `asisten` pengampu kelas |
| `attendance` | Catatan presensi praktikan (`present`, `late`) beserta koordinat & jarak | Backend Admin SDK (`create`/`update` client ditolak) |
| `permissionRequests` | Pengajuan izin praktikan beserta hasil sentimen lokal & keputusan asisten | `praktikan` (buat/AI) & `aslab`/`asisten` (putuskan) |
| `fines` | Tagihan denda keterlambatan praktikan | Backend Admin SDK |
| `paymentTransactions` | Riwayat transaksi pembayaran denda Midtrans | Backend Admin SDK |

---

## Endpoint Backend API

Server Express di [backend/src/server.js](backend/src/server.js) berjalan secara default pada port `3001`:

| Method & Path | Auth | Deskripsi |
| :--- | :--- | :--- |
| `GET /health` | Publik | Health check service backend |
| `POST /api/attendance/submit` | Bearer ID Token | Validasi status sesi, keanggotaan kelas, koordinat GPS dalam radius lab, serta pembuatan catatan presensi & denda otomatis jika terlambat |
| `POST /api/sessions/:sessionId/close` | Bearer ID Token | Menutup sesi praktikum dan memfinalisasi rekap presensi |
| `POST /api/payments/create` | Bearer ID Token | Membuat transaksi pembayaran denda ke Midtrans Snap |
| `POST /api/payments/webhook` | Midtrans Signature | Webhook verifikasi status pembayaran Midtrans dan pembaruan status `fines` |

---

## Konfigurasi Environment

### 1. Aplikasi Expo (`.env.local`)
Salin `.env.example` menjadi `.env.local` di root proyek:

```env
# Firebase Client Config (Wajib)
EXPO_PUBLIC_FIREBASE_API_KEY=your-firebase-web-api-key
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project-id.firebasestorage.app
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your-messaging-sender-id
EXPO_PUBLIC_FIREBASE_APP_ID=1:000000000000:web:0000000000000000000000

# Google Maps API Key (Wajib untuk config plugin / peta native)
GOOGLE_MAPS_API_KEY=your-google-maps-api-key

# URL Publik Backend Express (untuk presensi, tutup sesi, dan pembayaran Midtrans)
EXPO_PUBLIC_PAYMENT_API_URL=https://your-backend-domain.example
```

> **Penting:**
> - File `google-services.json` diletakkan di root proyek untuk konfigurasi Firebase Android.
> - Jangan pernah menaruh `MIDTRANS_SERVER_KEY` atau kredensial admin di `.env.local`.
> - Untuk **EAS Build**, pastikan seluruh variabel di atas juga didaftarkan pada **EAS Environment Variables**.

### 2. Backend Express (`backend/.env`)
Salin `backend/.env.example` menjadi `backend/.env`:

```env
PORT=3001

# Firebase Admin SDK (pilih path file service-account.json atau JSON string)
FIREBASE_PROJECT_ID=your-project-id
GOOGLE_APPLICATION_CREDENTIALS=./service-account.json
FIREBASE_SERVICE_ACCOUNT_JSON=

# Midtrans Sandbox
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxx
MIDTRANS_SIGNATURE_SECRET_KEY=SB-Mid-server-xxxx
MIDTRANS_IS_PRODUCTION=false

# Kebijakan fallback global jika session/class/lab tidak mengisi nilai
DEFAULT_GRACE_PERIOD_MINUTES=15
DEFAULT_LATE_FINE_AMOUNT=10000

# Push notification endpoint
EXPO_PUSH_URL=https://exp.host/--/api/v2/push/send
```

---

## Akun Uji / Seed

Gunakan kredensial berikut untuk menguji alur masing-masing role pada environment seed:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Praktikan** | `praktikan1@gmail.com` | `praktikan#1234` |
| **Asisten** | `asisten1@gmail.com` | `admin#1234` |
| **Aslab** | `aslab@gmail.com` | `aslab#1234` |

---

## Menjalankan & Build Aplikasi

### Development Lokal
```bash
# 1. Install dependensi frontend
npm install

# 2. Jalankan Expo dev server
npx expo start

# 3. Jalankan versi Web (http://localhost:8081)
npx expo start --web
```

### Menjalankan Backend Lokal
```bash
cd backend
npm install
npm start
```

### Verifikasi Kualitas Kode
```bash
npx tsc --noEmit
npx expo lint
```

### Deploy Security Rules & Build APK Preview (EAS)
```bash
# Deploy Firestore Rules
firebase deploy --only firestore:rules

# Build APK Preview Android via EAS
npx eas-cli@latest build --profile preview --platform android
```

---

## Design System

Panduan lengkap mengenai palet warna, gradasi primer/semantik, tipografi, ikon, struktur kartu, modal, dan animasi navigasi didokumentasikan pada [DESIGN.md](DESIGN.md).
