# Sprint 4 — Panduan Backend Presensi, Midtrans Sandbox, Security Rules & Build iOS/Android

Panduan ini melengkapi kontrak integrasi Sprint 4 pada [`README.md`](../README.md).

---

## 1. Menjalankan Backend Presensi & Pembayaran (`backend/`)

Backend Node.js/Express berada di folder [`backend/`](../backend/) dan menggunakan **Firebase Admin SDK** serta **Midtrans Snap Sandbox**.

### Langkah Setup
1. Masuk ke folder backend dan pasang dependensi:
   ```bash
   cd backend
   npm install
   ```
2. Salin [`backend/.env.example`](../backend/.env.example) menjadi `backend/.env`:
   - `FIREBASE_PROJECT_ID`: ID project Firebase aplikasi.
   - `GOOGLE_APPLICATION_CREDENTIALS` atau `FIREBASE_SERVICE_ACCOUNT_JSON`: kredensial Service Account Firebase Admin SDK (unduh dari Firebase Console → *Project Settings* → *Service accounts* → *Generate new private key*).
   - `MIDTRANS_SERVER_KEY` & `MIDTRANS_SIGNATURE_SECRET_KEY`: Server Key Sandbox dari Midtrans Dashboard → *Settings* → *Access Keys*.
   - `MIDTRANS_IS_PRODUCTION=false`
3. Verifikasi syntax dan jalankan unit test backend:
   ```bash
   npm run check
   npm test
   ```
4. Jalankan server:
   ```bash
   npm start
   ```
5. Daftarkan URL publik HTTPS backend pada environment aplikasi Expo (`.env` / EAS Env):
   ```env
   EXPO_PUBLIC_PAYMENT_API_URL=https://<domain-backend-kamu>
   ```
   *(Jangan pernah menaruh `MIDTRANS_SERVER_KEY` di `.env` aplikasi Expo).*

### Konfigurasi Webhook Midtrans Sandbox
1. Buka **Midtrans Dashboard (Sandbox)** → *Settings* → *Configuration*.
2. Isi **Payment Notification URL** dengan:
   ```text
   https://<domain-backend-kamu>/api/payments/webhook
   ```
3. Backend memverifikasi `signature_key` menggunakan `SHA512(order_id + status_code + gross_amount + MIDTRANS_SIGNATURE_SECRET_KEY)` secara idempoten dan memperbarui `paymentTransactions/{orderId}` serta `fines/{fineId}` sebelum mengirim push notification `payment_success` / `payment_failed`.

---

## 2. Deploy Firebase Security Rules (`firestore.rules`)

Deploy aturan terbaru (mendukung 3 peran `praktikan` / `asisten` / `aslab`, kebijakan denda, `fines`, dan `paymentTransactions` read-only dari client):

```bash
firebase use <project-id>
firebase deploy --only firestore:rules
```

---

## 3. Build & Pengujian Lintas Platform (iOS & Android)

### Android (Development Build & Preview APK)
```bash
# 1. Unggah kredensial FCM v1 agar push notification Android bekerja
npx eas-cli@latest credentials --platform android

# 2. Build APK Development Build (.apk)
npx eas-cli@latest build --profile development-device --platform android

# 3. Jalankan Metro server untuk Development Build
npx expo start --dev-client

# 4. Build APK Preview rilis uji coba final
npx eas-cli@latest build --profile preview --platform android
```

### iOS (Simulator & Perangkat Fisik)
- [`app.json`](../app.json) sudah dilengkapi `ios.bundleIdentifier` (`com.sirielfahri.ppkrnexpo58`), `ios.supportsTablet: false`, dan `ios.infoPlist.UIBackgroundModes: ["remote-notification"]`.
- [`eas.json`](../eas.json) menyediakan profil `development` (`ios.simulator: true`) untuk iOS Simulator dan `development-device` untuk perangkat fisik iPhone.

```bash
# Opsi A — iOS Simulator (macOS)
npx eas-cli@latest build --profile development --platform ios

# Opsi B — Perangkat iPhone Fisik (Apple Developer Account)
npx eas-cli@latest credentials --platform ios
npx eas-cli@latest device:create
npx eas-cli@latest build --profile development-device --platform ios
```
