# Konfigurasi Environment & Kontrak Skema Firestore (Sprint 2 & Sprint 3)

Dokumen ini menjelaskan konfigurasi environment, skema data Firestore, dan kontrak service layer aplikasi.

---

## 1. Variabel Konfigurasi Environment (`.env` & `.env.local`)

Aplikasi membaca konfigurasi Firebase client melalui variabel `EXPO_PUBLIC_*` di [`src/services/firebase/config.ts`](../src/services/firebase/config.ts), serta key Google Maps Android melalui [`app.config.js`](../app.config.js). Analisis sentimen alasan izin memakai model EDOM lokal di folder [`ai/`](../ai/) dan tidak memerlukan endpoint AI.

1. Salin [`.env.example`](../.env.example) menjadi `.env` (dan isi `.env.local` untuk `GOOGLE_MAPS_API_KEY`) di root proyek.
2. Isi variabel berikut:

| Variabel | Wajib | Keterangan |
| --- | :---: | --- |
| `EXPO_PUBLIC_FIREBASE_API_KEY` | Ya | API Key Web App dari Firebase Console |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` | Ya | `<project-id>.firebaseapp.com` |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID` | Ya | ID project Firebase |
| `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` | Opsional | `<project-id>.firebasestorage.app` |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Opsional | Nomor pengirim FCM/project number |
| `EXPO_PUBLIC_FIREBASE_APP_ID` | Ya | App ID Web (`1:...:web:...`) |
| `GOOGLE_MAPS_API_KEY` | Ya (Android) | Key Google Maps SDK for Android di `.env.local` untuk build/run native |
| `EXPO_PUBLIC_AI_CLASSIFIER_API_KEY` | Opsional | Bearer token API AI (jika dibutuhkan endpoint pengajar) |
| `EXPO_PUBLIC_PUSH_DISPATCH_MODE` | Opsional | `client` (default, via Expo Push API) atau `server` (bila memakai Cloud Functions) |
| `EXPO_PUBLIC_PUSH_SERVICE_URL` | Opsional | Endpoint pengiriman Expo Push API (default `https://exp.host/--/api/v2/push/send`) |

> **Keamanan Repository:** Berkas `.env`, `.env*.local`, `google-services.json`, dan `GoogleService-Info.plist` telah dimasukkan ke [`.gitignore`](../.gitignore) agar tidak ikut ter-commit.

---

## 2. Sumber Peran Tepercaya & Otorisasi

- Setiap pengguna memiliki dokumen profil di `users/{uid}` dengan `uid` yang sama persis dengan `request.auth.uid` Firebase Authentication.
- Field `role` bernilai `'praktikan'`, `'asisten'`, atau `'aslab'`.
- Registrasi praktikan membuat profil ber-role `praktikan` melalui aplikasi. Pada paket Spark, akun dan profil Asisten (`role: 'asisten'`) serta Aslab dibuat oleh administrator melalui Firebase Console; client tidak dapat menaikkan role sendiri.
- Untuk menambahkan Asisten di Spark, administrator membuat akun di Firebase Authentication, lalu membuat `users/{uid}` dengan `uid`, `name`, `email`, `identifier`, `role: 'asisten'`, `createdAt`, dan `updatedAt`. Setelah itu Aslab menambahkan UID tersebut ke kelas terkait.

---

## 3. Skema Koleksi Cloud Firestore

Nama koleksi dan helper ID deterministik didefinisikan di [`src/services/firestore-schema.ts`](../src/services/firestore-schema.ts).

### 3.1 `users/{uid}`
Profil pengguna terikat pada `uid` Firebase Auth.
- `uid`: `string` (wajib, `== uid` dokumen)
- `name`: `string` (wajib)
- `email`: `string` (wajib, huruf kecil)
- `identifier`: `string` (wajib — NIM untuk praktikan, NIP/ID asisten untuk asisten)
- `role`: `'praktikan' | 'asisten' | 'aslab'` (wajib)
- `pushTokens`: `string[]` (opsional, Expo Push Token untuk perangkat pengguna)
- `pushTokenUpdatedAt`: `Timestamp` (opsional, waktu token terakhir didaftarkan)
- `createdAt`: `Timestamp`
- `updatedAt`: `Timestamp`

### 3.2 `classes/{classId}`
Data kelas praktikum yang dikelola Aslab. Satu mata kuliah (`practicalName`) dapat memiliki banyak kelas (`name`).
- `name`: `string` (wajib, mis. `"PPK A1"`)
- `practicalName`: `string` (wajib, mis. `"Pengembangan Platform Khusus"`)
- `labId`: `string` (wajib, referensi ke `labs/{labId}`)
- `labName`: `string` (wajib, denormalisasi nama laboratorium)
- `gracePeriodMinutes`: `integer` (wajib, 0–1440 menit)
- `assistantIds`: `string[]` (daftar `uid` asisten pengampu kelas)
- `createdAt`, `updatedAt`: `Timestamp`

Impor CSV kelas membuat beberapa kelas untuk satu mata kuliah per proses. Mata kuliah, laboratorium, dan batas keterlambatan ditentukan sebelum baris impor diterima.
Penghapusan kelas oleh Aslab meminta dua konfirmasi, lalu menghapus anggota kelas, sesi, presensi, dan pengajuan izin terkait sebelum dokumen kelas dihapus.

### 3.3 `classMembers/{classId}_{studentId}`
Relasi keanggotaan praktikan pada kelas. ID dokumen deterministik: `classMemberId(classId, studentId)`.
- `classId`: `string` (wajib)
- `className`: `string` (wajib, denormalisasi nama kelas)
- `studentId`: `string` (wajib, `uid` praktikan)
- `studentName`: `string` (wajib)
- `studentIdentifier`: `string` (wajib, NIM praktikan)
- `createdAt`: `Timestamp`

### 3.4 `sessions/{sessionId}`
Jadwal dan status sesi pertemuan praktikum.
- `classId`: `string` (wajib, referensi ke `classes/{classId}`)
- `className`: `string` (wajib, mis. `"TI-3A"`)
- `practicalName`: `string` (wajib)
- `date`: `string` (wajib, format `YYYY-MM-DD`)
- `startTime`: `string` (wajib, format `HH:mm`)
- `endTime`: `string` (wajib, format `HH:mm`)
- `status`: `'scheduled' | 'open' | 'closed'` (wajib)
- Saat asisten membuka sesi, `labId`/`labName` disimpan sebagai lokasi sesi yang dipilih. Nilai awal berasal dari laboratorium kelas; asisten boleh memilih lab aktif lain. Setelah sesi dibuka, lokasi sesi tidak dapat diubah.
- `gracePeriodMinutes`: `integer` 0–1440 (wajib pada sesi baru, default dari kebijakan kelas yang ditetapkan Aslab). Asisten dapat mengubah toleransi khusus sesi saat mengedit jadwal atau membuka sesi; perubahan tidak mengubah kebijakan kelas.
- `topic`: `string` (opsional)
- `room`: `string` (opsional)
- `assistantName`: `string` (opsional)
- `labId`: `string` (wajib untuk Sprint 3, referensi ke `labs/{labId}`)
- `labName`: `string` (opsional, denormalisasi untuk tampilan)
- `updatedAt`: `Timestamp`

### 3.5 `labs/{labId}`
Data laboratorium yang dikelola Aslab sebagai acuan marker Maps, validasi radius presensi, dan kebijakan dasar keterlambatan/denda.
- `name`: `string` (wajib)
- `courseName`: `string` (opsional, mata kuliah terkait lab)
- `latitude`: `number` (wajib, rentang -90 sampai 90)
- `longitude`: `number` (wajib, rentang -180 sampai 180)
- `radiusMeters`: `number` (wajib, rentang lebih besar dari 0 sampai 10.000 meter)
- `gracePeriodMinutes`: `integer` (opsional, default `15`, rentang 0–1440 menit)
- `lateFineAmount`: `integer` (opsional, default `10000`, nominal denda tetap dalam IDR)
- `assistantIds`, `aslabIds`: `string[]` (opsional, daftar UID pengampu/aslab)
- `building`: `string` (opsional)
- `description`: `string` (opsional)
- `createdAt`, `updatedAt`: `Timestamp` (opsional)

Penghapusan lab meminta dua konfirmasi. Jika lab digunakan kelas atau sesi, aplikasi juga menghapus kelas terkait, keanggotaan kelas, sesi, presensi, dan permintaan izin; akun pengguna Firebase Authentication tetap dipertahankan.

### 3.5.1 `labMembers/{labId}_{uid}`
Penempatan anggota pada laboratorium yang dikelola Aslab.
- `labId`, `userId`, `role`, `identifier`, `name`: wajib; `role` berupa `praktikan` atau `asisten`.
- `classId`: opsional, kelas yang terkait dengan penempatan.
- `createdAt`, `updatedAt`: timestamp.
- Dokumen penempatan praktikan dilengkapi dengan `labId` pada `classMembers/{classId}_{uid}` agar riwayat kelas tetap dapat dibaca oleh praktikan dan asisten.
- Hanya role Aslab yang dapat membuat, mengubah, atau menghapus penempatan ini. Role asisten tetap dapat membaca lab sebagai acuan sesi/presensi, tetapi tidak dapat mengubah konfigurasi lab.

### 3.6 `attendance/{sessionId}_{studentId}`
Catatan kehadiran praktikan. ID dokumen deterministik: `attendanceId(sessionId, studentId)` + dibuat melalui transaksi Firestore ([`submitAttendance`](../src/services/attendance-service.ts)) sehingga presensi ganda tidak dapat dibuat.
- `sessionId`: `string` (wajib)
- `classId`: `string` (wajib)
- `studentId`: `string` (wajib, `== request.auth.uid`)
- `studentName`: `string` (wajib)
- `studentIdentifier`: `string` (wajib, NIM)
- `attendedAt`: `Timestamp` (wajib, `serverTimestamp()`)
- `createdAt`: `Timestamp`
- `latitude`: `number` (wajib untuk presensi Sprint 3)
- `longitude`: `number` (wajib untuk presensi Sprint 3)
- `distanceMeters`: `number` (wajib untuk presensi Sprint 3)

### 3.7 `permissionRequests/{sessionId}_{studentId}`
Pengajuan izin praktikan untuk sesi tertentu. ID dokumen deterministik: `permissionRequestId(sessionId, studentId)`.
- `sessionId`: `string` (wajib)
- `classId`: `string` (wajib)
- `studentId`: `string` (wajib, `== request.auth.uid`)
- `studentName`: `string` (wajib)
- `studentIdentifier`: `string` (wajib, NIM)
- `practicalName`: `string` (wajib)
- `className`: `string` (wajib)
- `sessionDate`: `string` (wajib, `YYYY-MM-DD`)
- `reason`: `string` (wajib, 10–500 karakter)
- `status`: `'pending' | 'approved' | 'rejected'` (wajib — saat dibuat oleh praktikan selalu `'pending'`)
- `aiClassification`: `map` (terpisah dari `status` keputusan!)
  - `status`: `'pending' | 'success' | 'failed' | 'skipped'`
  - `sentiment`: `string | null` (`positif`, `netral`, atau `negatif`)
  - `confidence`: `null` untuk model EDOM (skor model bukan probabilitas)
  - `error`: `string | null`
  - `classifiedAt`: `Timestamp | null`
- `createdAt`: `Timestamp`
- `updatedAt`: `Timestamp`
- `decidedAt`: `Timestamp | null` (diisi asisten saat menerima/menolak)
- `decidedBy`: `string | null` (`uid` asisten)
- `decidedByName`: `string | null` (nama asisten)
- `decisionNote`: `string | null` (catatan keputusan asisten, opsional)

### 3.8 `fines/{sessionId}_{studentId}` (Sprint 4)
Tagihan denda keterlambatan deterministik yang ditulis oleh backend (`POST /api/attendance/submit`).
- `studentId`, `studentName`, `studentIdentifier`, `sessionId`, `classId`, `labId`, `attendanceId`, `practicalName`, `sessionDate`: `string`
- `amount`: `integer` (nominal tetap IDR; prioritas: sesi → kelas → lab → `10000`)
- `lateMinutes`: `integer`
- `status`: `'pending' | 'paid'`
- `latestTransactionId`: `string | null`
- `createdAt`: `Timestamp`
- `paidAt`: `Timestamp | null`

### 3.9 `paymentTransactions/{orderId}` (Sprint 4)
Riwayat transaksi checkout Midtrans Snap Sandbox yang dibuat oleh `POST /api/payments/create` dan difinalisasi oleh `POST /api/payments/webhook`.
- `orderId`, `fineId`, `sessionId`, `studentId`: `string`
- `amount`: `integer`
- `paymentType`, `snapToken`, `redirectUrl`, `midtransTransactionStatus`: `string | null`
- `status`: `'pending' | 'success' | 'failed'`
- `paidAt`, `createdAt`, `updatedAt`: `Timestamp | null`

---

## 4. Kontrak Service Layer

Seluruh kode layar tidak memanggil SDK Firestore secara langsung, melainkan melalui:

### Layanan praktikan, autentikasi & perangkat
- [`src/services/auth-service.ts`](../src/services/auth-service.ts) — login, registrasi praktikan, reset sandi, logout, dan listener profil `users/{uid}`.
- [`src/services/student-data-service.ts`](../src/services/student-data-service.ts) — listener real-time keanggotaan kelas, kelas, peserta, laboratorium, sesi, presensi, dan pengajuan izin milik praktikan.
- [`src/services/attendance-service.ts`](../src/services/attendance-service.ts) — validasi status sesi, cek radius laboratorium (Haversine via [`src/utils/distance.ts`](../src/utils/distance.ts)), dan transaksi presensi anti-duplikat.
- [`src/services/location-service.ts`](../src/services/location-service.ts) — permintaan izin lokasi foreground, pembacaan koordinat GPS terkini, serta pemantauan posisi untuk Peta Lab.
- [`src/services/notification-service.ts`](../src/services/notification-service.ts) — pendaftaran & pembersihan Expo Push Token di `users/{uid}.pushTokens`.
- [`src/services/permission-service.ts`](../src/services/permission-service.ts) — validasi alasan, transaksi pembuatan pengajuan izin (`pending`), dan penyimpanan hasil sentimen lokal.
- [`src/services/ai-classifier.ts`](../src/services/ai-classifier.ts) — inferensi sentimen lokal dengan model EDOM; teks alasan tidak dikirim ke API AI.

### Layanan asisten, laboratorium, push dispatch & security rules
- [`src/services/assistant-data-service.ts`](../src/services/assistant-data-service.ts) — listener real-time dan CRUD kelas, peserta, sesi (beserta relasi `labId`/`labName`), pembukaan/penutupan sesi, rekap presensi, dan keputusan izin.
- [`src/services/lab-service.ts`](../src/services/lab-service.ts) — listener real-time dan CRUD koleksi `labs` beserta validasi rentang koordinat dan radius.
- [`src/services/notification-dispatch-service.ts`](../src/services/notification-dispatch-service.ts) — pemicu & pengiriman push notification non-blocking untuk event `session_opened`, `schedule_changed`, serta `permission_approved`/`permission_rejected`.

---

## 5. Ringkasan Firebase Security Rules (`firestore.rules`)

Aturan akses lengkap didefinisikan di [`firestore.rules`](../firestore.rules):
- **Akses Publik Ditolak:** Seluruh koleksi membutuhkan `request.auth != null && request.auth.uid != null`.
- **`users/{uid}`:** Pembaruan dari client tidak dapat mengubah `role` atau `uid`. Profil praktikan dibuat melalui Rules; profil asisten dan Aslab ditetapkan administrator melalui Firebase Console.
- **`labs/{labId}`:** Terbaca oleh pengguna terautentikasi; tambah/ubah/hapus hanya oleh asisten berwenang dengan validasi koordinat `[-90, 90]` / `[-180, 180]` dan `radiusMeters` `(0, 10000]`.
- **`classes/{classId}` & `classMembers/{memberId}`:** Terbaca oleh pengguna terautentikasi; perubahan kelas hanya oleh Aslab, dan penghapusan kelas hanya tersedia untuk Aslab. Penghapusan melalui aplikasi membersihkan anggota, sesi, presensi, dan pengajuan izin terkait sebelum menghapus kelas.
- **`sessions/{sessionId}`:** Terbaca oleh pengguna terautentikasi; tambah, ubah jadwal/lab (`labId`, `labName`), dan ubah status (`scheduled`/`open`/`closed`) hanya oleh pengelola/asisten kelas terkait. Pengelola dapat menghapus sesi dari client; aplikasi menutup sesi, menghapus seluruh `permissionRequests` (pending, approved, maupun rejected) dalam batch Firestore, lalu menghapus dokumen sesi.
- **`attendance/{sessionId}_{uid}`:** Asisten membaca semua presensi; praktikan hanya membaca miliknya. Praktikan hanya dapat `create` dengan ID deterministik saat sesi berstatus `open`, `labId` valid, dan metadata `latitude`, `longitude`, serta `distanceMeters <= lab.radiusMeters`. Operasi `update` selalu ditolak (`false`).
- **`permissionRequests/{sessionId}_{uid}`:** Asisten membaca semua izin dan memutuskan `approved`/`rejected` dengan mencatat `decidedBy == request.auth.uid`. Praktikan hanya membuat izin atas namanya sendiri (`status: 'pending'`) dan hanya boleh memperbarui field `aiClassification` & `updatedAt` selama masih `pending`.

Deploy aturan ke Firebase Project dengan Firebase CLI:
```bash
firebase deploy --only firestore:rules
```

Fitur registrasi role Asisten dan penghapusan sesi tidak memerlukan Cloud Functions. Penghapusan sesi memakai Firestore client SDK dan Rules; penetapan role Asisten tetap perlu dilakukan administrator melalui Firebase Console. Cloud Functions terjadwal untuk notifikasi adalah fitur terpisah dan memerlukan paket Blaze.
