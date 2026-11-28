# Batas Presensi dan Pengingat Keterlambatan

## Cara kerja di aplikasi

- Saat asisten membuka sesi, Firestore menyimpan `sessions/{sessionId}.openedAt` sebagai server timestamp.
- Batas presensi tepat waktu dihitung dari `openedAt + gracePeriodMinutes`. Default toleransinya 15 menit; jika `sessions/{sessionId}.gracePeriodMinutes` kosong, aplikasi menggunakan nilai `labs/{labId}.gracePeriodMinutes`, lalu fallback 15 menit.
- Presensi tepat pada batas masih tepat waktu. Presensi setelah batas dan sebelum sesi ditutup masuk kategori terlambat.
- Detail sesi praktikan dan asisten menampilkan batas waktu tepat waktu.
- Cloud Function memeriksa sesi terbuka setiap menit. Function mengirim pengingat kepada praktikan yang belum presensi lima menit sebelum batas dan mengirim pemberitahuan saat batas terlewati. Praktikan dengan izin yang sudah disetujui tidak menerima pengingat.
- Sesi pada lab yang sama tidak boleh memiliki rentang waktu yang beririsan. Periode yang tepat bersambung diperbolehkan; sesi 08.00–10.00 dan 10.00–12.00 tidak beririsan.

## Deploy pengingat

Source Cloud Function ada di `functions/index.js` dan memakai Firebase Admin SDK untuk membaca daftar anggota, presensi, izin, serta token push.

1. Pastikan project Firebase yang dipilih sama dengan project aplikasi.
2. Cloud Functions terjadwal memerlukan paket Blaze/billing dan Cloud Scheduler API aktif. Deploy pertama mungkin meminta persetujuan untuk mengaktifkan layanan Google Cloud.
3. Deploy Firestore Rules terbaru agar transisi `scheduled` ke `open` mencatat `openedAt` dari server:

   ```bash
   firebase use <project-id>
   firebase deploy --only firestore:rules
   ```

4. Dari root repository jalankan:

   ```bash
   cd functions
   npm install
   cd ..
   firebase use <project-id>
   firebase deploy --only functions:notifyAttendanceGraceDeadlines
   ```

5. Verifikasi fungsi `notifyAttendanceGraceDeadlines` dan job Scheduler yang dibuat Firebase di Firebase/Google Cloud Console. Kirim presensi uji sebelum batas dan pastikan token push praktikan sudah ada di `users/{uid}.pushTokens`.

Sesi yang sudah berstatus `open` sebelum field `openedAt` dipakai tidak punya titik mulai toleransi yang dapat dipercaya. Tutup sesi lama dan buat sesi baru untuk menguji alur ini; jangan mengisi waktu pembukaan secara manual dengan jam perangkat.

## Perubahan backend presensi yang masih perlu diterapkan

Source `/api/attendance/submit` dan endpoint penutupan sesi tidak berada di repository aplikasi ini. Backend tersebut harus diperbarui dan dideploy oleh pemilik service agar hasil presensi dan nominal denda konsisten dengan tampilan aplikasi:

- Saat menerima transisi sesi ke `open`, simpan `openedAt` dari waktu server. Client sudah mengirim server timestamp pada update status.
- Hitung batas tepat waktu dari `openedAt + gracePeriodMinutes`, dengan fallback ke `labs/{labId}.gracePeriodMinutes`, lalu 15 menit.
- Tetapkan status `on_time` sampai dan termasuk batas; setelahnya `late`. Hitung `lateMinutes` dari batas tersebut, bukan dari `sessions.startTime`.
- Tetap izinkan presensi terlambat selama sesi masih terbuka dan belum melewati waktu akhir sesi. Pembuatan denda tetap idempoten.

Client memeriksa bentrok jadwal sebelum membuat atau mengubah sesi dan sekali lagi saat asisten membuka sesi. Pemeriksaan ini menampilkan penolakan untuk jadwal yang beririsan, tetapi backend juga perlu menerapkan validasi yang sama agar dua permintaan serentak tidak dapat membuat bentrok.
