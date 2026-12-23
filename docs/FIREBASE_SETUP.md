# DiamondIQ — Firebase Blaze, Lock-Screen Push & Stripe Coach Setup Guide

DiamondIQ runs immediately in **Local / Demo Mode** right out of the box (`npm run dev`). Whenever you are ready to turn on live cloud sync across your Samsung tablet and your students' phones, follow these steps:

## 1. Create a Firebase Blaze Project
1. Open the [Firebase Console](https://console.firebase.google.com/) and create a project (e.g., `diamond-iq-lab`).
2. Upgrade the project to the **Blaze (pay-as-you-go)** plan (required for Cloud Functions v2 and hourly morning quote push scheduling—stays essentially free at single/small-academy traffic).
3. Enable:
   - **Authentication → Sign-in method → Email/Password**
   - **Cloud Firestore** (Production mode)
   - **Cloud Storage**
   - **Cloud Messaging → Web Push certificates → Generate key pair** (copy the VAPID key)

## 2. Configure Frontend `.env.local`
Copy `.env.example` to `.env.local` in the project root and paste your Firebase Web App keys and `VITE_FIREBASE_VAPID_KEY`.

## 3. Configure Backend Secrets (Founder Account + Stripe)
In `functions/.env` (never commit to Git):
```env
FOUNDER_COACH_EMAILS=your-coach-email@domain.com
ALLOWED_APP_ORIGINS=https://your-project.web.app,https://diamondiq.app
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_MONTHLY=price_...
STRIPE_PRICE_ANNUAL=price_...
```

## 4. Configure Cloud Storage CORS (Required for In-Browser MediaPipe Pose)
Create `cors.json`:
```json
[{ "origin": ["https://your-project.web.app", "http://localhost:5173"], "method": ["GET"], "maxAgeSeconds": 3600 }]
```
Apply with `gsutil cors set cors.json gs://<your-storage-bucket>`.

## 5. Deploy Rules, Cloud Functions & Hosting
```bash
npm run build
firebase deploy --only firestore:rules,storage,functions,hosting
```

## 5. Student Lock-Screen Morning Quote Alerts
- **Android (Samsung / Pixel):** Students sign in with the email & password you created for them and tap **Enable Lock-Screen Alerts** on the morning banner.
- **iPhone (iOS 16.4+):** Students tap **Share → Add to Home Screen** once, open the installed DiamondIQ icon, and tap **Enable Lock-Screen Alerts**.
