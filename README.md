# DiamondIQ — Baseball Video, S-Pen Markup & Holographic Biomechanics Lab

An installable multi-coach baseball analytics web app (PWA) for **Hitting**, **Pitching**, and **Catching** mechanics:

- **Video & S-Pen Studio:** Live camera capture, 240fps gallery import, fixed bottom controls (Rewind, Play/Pause, Slow-Mo `1x/0.5x/0.25x/0.1x`, Frame Scrub Slider with phase markers), palm-rejected S-Pen drawing, and universal WAV voiceover breakdowns (Samsung Android ↔ iPhone Safari).
- **Deep Analysis Tab:** Real-time glowing blue 3D holographic athlete (Three.js Fresnel X-Ray shader + Canvas2D fallback) driven by tracked 33-landmark pose frames, showing live weight load, weight transfer curves, and **Green / Yellow / Orange / Red** power-loss markers.
- **Pro Compare Lab:** Synced Side-by-Side & Gold Ghost Overlay against built-in R/L Pro models and Coach Pro clips.
- **Progress Tab:** Baselines (Max MPH, Exit Velo, Pop-Time, Power Transfer), trend graphs, and an auto-filling slice-by-slice **Next-Goal Pie Chart**.
- **Cloud-Synced Coaching & Student Hub:** Closed coach-provisioned student logins (email + password), multi-coach Stripe subscription expansion, daily lock-screen motivational quote push notifications, Workouts, Nutrition, Updates, and Profile tabs.

## Quick Start (Instant Demo Mode)
```bash
npm install
npm run dev
```

## Production Firebase Blaze + Stripe Setup
See [docs/FIREBASE_SETUP.md](./docs/FIREBASE_SETUP.md).
