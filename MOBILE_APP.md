# Part-Timers — Mobile App Guide (Android APK / iOS / PWA)

**Part-Timers** is configured as both:
1. **Native Android App (Capacitor)** — located in `workon_ai/frontend/android/` (compiles to a real `.apk` / `.aab` installable on phones).
2. **Installable Progressive Web App (PWA)** — works immediately from Chrome / Edge / Safari on Android, iOS, and Desktop via `manifest.webmanifest` and `sw.js`.

---

## 1. Point the App to Your Live Backend

Before building the `.apk`, set `VITE_API_URL` in `workon_ai/frontend/.env`:

```env
# For Android Emulator talking to your local PC backend:
VITE_API_URL=http://10.0.2.2:8000

# For a real phone on the same Wi-Fi (replace with your PC IP):
# VITE_API_URL=http://192.168.1.10:8000

# For production (deployed backend on Render/AWS):
# VITE_API_URL=https://your-part-timers-backend.onrender.com
```

---

## 2. Build the Real Android App (`.apk`)

```powershell
cd workon_ai/frontend

# Build React/Vite bundle & sync into native Android project
npm run app:sync

# Option A: Open in Android Studio (Build -> Build Bundle(s) / APK(s) -> Build APK)
npx cap open android

# Option B: Build debug APK from CLI (requires Android SDK / Java JDK 17+)
cd android
.\gradlew.bat assembleDebug
```

The generated APK will be at:
```
workon_ai/frontend/android/app/build/outputs/apk/debug/app-debug.apk
```

Copy `app-debug.apk` to any Android phone and tap it to install **Part-Timers**.

---

## 3. Android Permissions Included
- `INTERNET` — API & live WebSocket tracking
- `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` — GPS pickup & live driver movement
- `CAMERA` — Parcel photo check & worker KYC document upload
- `POST_NOTIFICATIONS` — Live booking offers & order updates

---

## 4. Enable Real SMS OTP on Mobile Phones
Create `workon_ai/backend/.env` (from `.env.example`) and configure **Fast2SMS**, **Twilio**, **MSG91**, or **SMTP**, with `OTP_SANDBOX_MODE=false`. Restart the backend — OTPs will immediately be sent to real mobile phones and emails.

---

## 5. Standalone Admin Portal
The **Admin Portal** stays completely separate in `workon_ai/admin_portal/` (`http://127.0.0.1:5174`), so admin controls are never packaged inside the customer/worker mobile app.
